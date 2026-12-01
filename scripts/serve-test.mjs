import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {root} from './build-manifest.mjs';
const mime={'.md':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff':'font/woff'};
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/mock/form'){
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  setTimeout(()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({result:'fail',message:{account:'<b>请使用其他用户名</b>'}}));},350);return;
 }
 const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/tests/browser/fixture.html':url.pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);}catch{res.writeHead(404).end('Not found');}
});
server.listen(Number(process.env.PORT||0),'127.0.0.1',()=>console.log(`http://127.0.0.1:${server.address().port}`));
