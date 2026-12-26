const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const colors = {
  navy: [15, 31, 43],
  green: [36, 106, 67],
  pale: [239, 247, 241],
  stripe: [247, 249, 250],
  line: [220, 226, 230],
  text: [28, 39, 47],
  muted: [94, 108, 117],
  white: [255, 255, 255],
};

function ascii(value) {
  return String(value ?? '')
    .replaceAll('₨', 'PKR ')
    .replaceAll('₹', 'Rs. ')
    .replaceAll('—', '-')
    .replaceAll('–', '-')
    .replaceAll('·', ' | ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?');
}

function escapeText(value) {
  return ascii(value).replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
}

function rgb(color) {
  return color.map(channel => (channel / 255).toFixed(4)).join(' ');
}

function rect(commands, x, top, width, height, color) {
  const y = PAGE_HEIGHT - top - height;
  commands.push(`q ${rgb(color)} rg ${x} ${y} ${width} ${height} re f Q`);
}

function line(commands, x1, top1, x2, top2, color = colors.line, width = 0.7) {
  commands.push(`q ${rgb(color)} RG ${width} w ${x1} ${PAGE_HEIGHT - top1} m ${x2} ${PAGE_HEIGHT - top2} l S Q`);
}

function text(commands, value, x, top, size = 9, bold = false, color = colors.text, maxChars = Infinity) {
  let clean = ascii(value);
  if (clean.length > maxChars) clean = clean.slice(0, Math.max(1, maxChars - 3)) + '...';
  clean = escapeText(clean);
  const y = PAGE_HEIGHT - top - size;
  commands.push(`q ${rgb(color)} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${clean}) Tj ET Q`);
}

// Approximate Helvetica widths with extra room for uppercase and wide letters.
function textWidth(value, size) {
  return [...value].reduce((width, char) =>
    width + (/[MW@%m]/.test(char) ? .94 : /[ilI .,:'|!]/.test(char) ? .32 : /[A-Z]/.test(char) ? .75 : .57), 0) * size;
}

function wrapCell(value, width) {
  const words = ascii(value).split(/ +/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (current && textWidth(current + ' ' + word, 8) <= width) {
      current += ' ' + word;
      continue;
    }
    if (current) lines.push(current);
    current = '';
    for (const letter of word) {
      if (current && textWidth(current + letter, 8) > width) {
        lines.push(current);
        current = '';
      }
      current += letter;
    }
  }
  if (current) lines.push(current);
  if (lines.length > 4) {
    lines.length = 4;
    while (lines[3] && textWidth(lines[3] + '...', 8) > width) lines[3] = lines[3].slice(0, -1);
    lines[3] += '...';
  }
  return lines;
}

function drawFirstPageHeader(commands, title, subtitle, summaries) {
  rect(commands, MARGIN, 34, CONTENT_WIDTH, 104, colors.navy);
  text(commands, 'D.A STORE', MARGIN + 18, 49, 12, true, [151, 230, 179]);
  text(commands, title, MARGIN + 18, 72, 21, true, colors.white);
  text(commands, subtitle, MARGIN + 18, 104, 9, false, [210, 222, 228], 82);

  const gap = 10;
  const cardWidth = (CONTENT_WIDTH - gap * 2) / 3;
  const top = 153;
  summaries.forEach((summary, index) => {
    const x = MARGIN + index * (cardWidth + gap);
    rect(commands, x, top, cardWidth, 58, colors.pale);
    text(commands, summary.label, x + 10, top + 9, 8, true, colors.green, 30);
    text(commands, summary.value, x + 10, top + 28, 13, true, colors.text, 22);
  });
}

function drawContinuationHeader(commands, title, subtitle) {
  text(commands, 'D.A STORE', MARGIN, 28, 9, true, colors.green);
  text(commands, title, MARGIN, 46, 14, true, colors.navy);
  text(commands, subtitle, MARGIN, 67, 8, false, colors.muted, 100);
  line(commands, MARGIN, 82, PAGE_WIDTH - MARGIN, 82, colors.green, 1.4);
}

function drawTableHeader(commands, columns, top) {
  rect(commands, MARGIN, top, CONTENT_WIDTH, 24, colors.green);
  let x = MARGIN;
  columns.forEach((column) => {
    text(commands, column.label, x + 7, top + 7, 8, true, colors.white, Math.floor((column.width - 12) / 4.4));
    x += column.width;
  });
  return top + 24;
}

/** Creates and downloads a simple, paginated A4 PDF report without a server dependency. */
export function downloadTablePdf({ fileName, title, subtitle, summaries, columns, rows }) {
  const totalColumnWidth = columns.reduce((sum, column) => sum + column.width, 0);
  columns = columns.map(column => ({ ...column, width: CONTENT_WIDTH * column.width / totalColumnWidth }));
  const pageCommands = [];
  let current = [];
  let top = drawTableHeader(current, columns, 228);
  pageCommands.push(current);
  const pageBottom = PAGE_HEIGHT - 54;

  rows.forEach((row, rowIndex) => {
    const cells = columns.map(column =>
      wrapCell(typeof column.value === 'function' ? column.value(row) : row[column.key], column.width - 14));
    const rowHeight = Math.max(22, ...cells.map(cell => cell.length * 10 + 12));
    if (top + rowHeight > pageBottom) {
      current = [];
      drawContinuationHeader(current, title, subtitle);
      top = drawTableHeader(current, columns, 94);
      pageCommands.push(current);
    }
    if (rowIndex % 2 === 1) rect(current, MARGIN, top, CONTENT_WIDTH, rowHeight, colors.stripe);
    let x = MARGIN;
    columns.forEach((column, index) => {
      cells[index].forEach((value, lineIndex) => {
        const left = column.align === 'right' ? x + column.width - 7 - textWidth(value, 8) : x + 7;
        text(current, value, left, top + 7 + lineIndex * 10, 8);
      });
      x += column.width;
    });
    line(current, MARGIN, top + rowHeight, PAGE_WIDTH - MARGIN, top + rowHeight);
    top += rowHeight;
  });
  if (rows.length === 0) {
    const rowHeight = 22;
    rect(current, MARGIN, top, CONTENT_WIDTH, rowHeight, colors.stripe);
    text(current, 'No records found for this report period.', MARGIN + 8, top + 7, 8, false, colors.muted);
    line(current, MARGIN, top + rowHeight, PAGE_WIDTH - MARGIN, top + rowHeight);
  }

  drawFirstPageHeader(pageCommands[0], title, subtitle, summaries);
  const generated = new Date().toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });
  const pageStreams = pageCommands.map((commands, index) => {
    line(commands, MARGIN, PAGE_HEIGHT - 40, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 40);
    text(commands, `Generated ${generated}`, MARGIN, PAGE_HEIGHT - 31, 7, false, colors.muted);
    const pageLabel = `Page ${index + 1} of ${pageCommands.length}`;
    text(commands, pageLabel, PAGE_WIDTH - MARGIN - pageLabel.length * 3.8, PAGE_HEIGHT - 31, 7, false, colors.muted);
    return commands.join('\n');
  });

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  const pageIds = [];
  pageStreams.forEach((stream) => {
    const contentId = objects.length + 1;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = objects.length + 1;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(`${pageId} 0 R`);
  });
  objects[1] = `<< /Type /Pages /Kids [${pageIds.join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
