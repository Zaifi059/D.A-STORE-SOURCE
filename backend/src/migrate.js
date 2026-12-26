import fs from 'fs';
import path from 'path';
import pg from 'pg';

const migrationsDir = process.env.MIGRATIONS_DIR || path.join(process.cwd(), 'migrations');
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

if (!fs.existsSync(migrationsDir)) {
  console.error(`Migrations directory not found: ${migrationsDir}`);
  process.exit(1);
}

const files = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

const client = new pg.Client({ connectionString });

async function applied(filename) {
  const { rows } = await client.query(
    'select 1 from public.schema_migrations where filename = $1',
    [filename]
  );
  return rows.length > 0;
}

async function main() {
  await client.connect();
  await client.query(`
    create table if not exists public.schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  let ran = 0;
  for (const file of files) {
    if (await applied(file)) {
      console.log(`skip ${file}`);
      continue;
    }
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    console.log(`apply ${file}`);
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query(
        'insert into public.schema_migrations (filename) values ($1)',
        [file]
      );
      await client.query('commit');
      ran += 1;
    } catch (err) {
      await client.query('rollback');
      throw err;
    }
  }
  console.log(`Migrations done (${ran} new, ${files.length} total files).`);
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});