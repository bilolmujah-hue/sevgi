// Lokal build. Faqat Past, 1280×720. Xonalar orasida personaj Rapier orqali yuradi.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright-core';
import {AV_M} from './lib.mjs';

const root=resolve(process.env.GAME_DIST || 'game/dist');
const out=resolve('game/docs/a6');
await mkdir(out,{recursive:true});
const types={'.js':'application/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.webp':'image/webp','.png':'image/png','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  if(name==='/favicon.ico'){res.writeHead(204).end();return}
  const p=resolve(root,'.'+(name==='/'?'/index.html':name));
  try{
    if(!p.startsWith(root+sep))throw Error();
    const data=await readFile(p);
    res.writeHead(200,{'Content-Type':types[extname(p)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
const timer=setTimeout(async()=>{console.error('110 s limit');await browser?.close();server.close();process.exitCode=1},110000);
try{
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--window-size=1280,720','--mute-audio',...(process.env.SOFT_GL?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'])]});
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(['error','warning'].includes(m.type())) console.log(m.text().slice(0,400))});
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack?.slice(0,580))});
  page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url())});
  await page.addInitScript(av=>localStorage.setItem('sevgi.avatar',JSON.stringify(av)),AV_M);
  await page.goto('http://127.0.0.1:'+server.address().port+'/?q=low');
  await page.waitForFunction(()=>window.__sevgi?.interiors.inside==='home' && __sevgi.interiors.ctxOf('home').home.furniture.list.length>=10,null,{timeout:42000});
  await page.waitForTimeout(2200);
  console.log(await page.evaluate(()=>{
    const {quality,renderer,interiors}=__sevgi,gl=renderer.getContext();
    if(quality.id!=='low'||gl.drawingBufferWidth>1280||gl.drawingBufferHeight>720)throw Error('QA resolution');
    return {quality:quality.id,dimensions:[gl.drawingBufferWidth,gl.drawingBufferHeight],gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER),calls:renderer.info.render.calls,items:interiors.ctxOf('home').home.furniture.list.length}
  }));
  const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:out+'/'+name+'.jpg',quality:89})};
  const go=async(x,z,yaw,y=12)=>page.evaluate(([x,z,yaw,y])=>__sevgi.interiors.teleportLocal({x,z,yaw,y}),[x,z,yaw,y]);
  const walk=async(...points)=>console.log('walk',await page.evaluate(points=>{
    const {player,physics,interiors}=__sevgi,p=player.state.position;
    const steps=(x,z)=>{player.setInput({move:{x:-x,y:z},run:false},0);physics.step(1/60);player.interpolate(1)};
    const path=[];
    for(const [x,z,room] of points){
      for(let i=0;i<520;i++){
        const dx=x+6000-p.x,dz=z+6000-p.z,d=Math.hypot(dx,dz);
        if(d<.09)break;
        steps(dx/d,dz/d);
      }
      for(let i=0;i<22;i++)steps(0,0);
      const a=p.x-6000,b=p.z-6000;
      if(Math.hypot(x-a,z-b)>.22||Math.abs(p.y-12)>.14)throw Error('Blocked '+JSON.stringify({x,z,a,b,y:p.y}));
      if(room && interiors.ctxOf('home').home.roomAt(a,b)!==room)throw Error(room);
      path.push(room||[a.toFixed(1),b.toFixed(1)]);
    }return path;
  },points));
  await shot('01-living');
  await walk([10.5,-.9,'living'],[10.5,-3],[7.5,-3,'hall']);
  await walk([7.5,.43,'bath'],[6.61,.43],[6.61,1.38]);
  await shot('02-shower');
  await walk([6.61,.35],[7.5,.35],[7.5,-3],[7.5,-6.56,'bed']);
  await walk([7.5,-3],[10.6,-3],[10.6,-.65],[15.54,-.65],[15.54,-4.0],[16.2,-4.05],[16.2,-6.3,'kitchen']);
  await walk([16.2,-4.06],[17.16,-4.06],[17.23,-3.18],[18.94,-3.18,'balcony']);
  await go(7.5,-1.88,0);
  await shot('03-hall');
  await go(7.64,.85,1.93);
  await shot('04-bath');
  const fps=await page.evaluate(async()=>{const start=performance.now();let n=0;do{await new Promise(requestAnimationFrame);n++}while(performance.now()-start<2000);return Math.round(n*10000/(performance.now()-start))/10});
  console.log({fps,errors});
  assert.deepEqual(errors,[]);
} finally {clearTimeout(timer);await browser?.close();server.close()}
