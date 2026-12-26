import os, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("31.97.215.18", username="root", password=os.environ["REMOTE_SSH_PASSWORD"], timeout=60, allow_agent=False, look_for_keys=False)
cmd = r"""for f in index-DbEPg0TF.js Root-BXmY53pt.js; do
  echo "== $f =="
  docker exec da-store-frontend sh -c "grep -oE 'Invalid [^\"]{5,80}' /usr/share/nginx/html/assets/$f 2>/dev/null | sort -u | head -10"
  docker exec da-store-frontend sh -c "grep -oE 'supabaseUrl[^,]{0,40}' /usr/share/nginx/html/assets/$f 2>/dev/null | head -5"
done
docker exec da-store-frontend sh -c "node -e \"
const http=require('http');
http.get('http://127.0.0.1/api/rest/v1/products?select=id&limit=1',{headers:{apikey:'x',Authorization:'Bearer x'}},res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>console.log(res.statusCode,d.slice(0,120)))}).on('error',e=>console.error(e));
\" 2>&1 || echo no-node"
"""
_, o, _ = c.exec_command(cmd, get_pty=True, timeout=60)
print(o.read().decode(errors="replace"))
c.close()