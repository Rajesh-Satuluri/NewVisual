const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const MIME={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html'};
const root=process.env.ROOT||'/home/user/NewVisual/db-scale';
const srv=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(root,p);fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);s.end();return;}s.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});s.end(d);});});
(async()=>{await new Promise(r=>srv.listen(0,r));const port=srv.address().port;
const b=await chromium.launch({args:['--no-sandbox']});const pg=await b.newPage({viewport:{width:1440,height:900}});
const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const [hash,...times]=process.argv.slice(2);
await pg.goto(`http://localhost:${port}/#/${hash}`,{waitUntil:'networkidle'});
let t0=0;for(const t of times){await pg.waitForTimeout(+t-t0);t0=+t;await pg.screenshot({path:`beat-${hash.replace(/\//g,'_')}-${t}.png`,clip:{x:290,y:60,width:1150,height:840}});}
console.log('errs',errs);await b.close();srv.close();})();
