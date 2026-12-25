// Lokal build. Faqat Past, 1280×720. Xonalar orasida personaj Rapier orqali yuradi.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {chromium} from 'playwright-core';
import {AV_M,AV_F} from './lib.mjs';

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
  await page.addInitScript(av=>localStorage.setItem('sevgi.avatar',JSON.stringify(av)),process.env.FEMALE?AV_F:AV_M);
  await page.goto('http://127.0.0.1:'+server.address().port+'/?q=low');
  await page.waitForFunction(()=>window.__sevgi?.interiors.inside==='home' && __sevgi.interiors.ctxOf('home').home.furniture.list.length>=10,null,{timeout:42000});
  await page.waitForFunction(()=>window.__shaharIsidi,null,{timeout:25000}).catch(()=>{});
  await page.waitForTimeout(1200);
  console.log(await page.evaluate(()=>{
    const {quality,renderer,interiors}=__sevgi,gl=renderer.getContext();
    if(quality.id!=='low'||gl.drawingBufferWidth>1280||gl.drawingBufferHeight>720)throw Error('QA resolution');
    return {quality:quality.id,dimensions:[gl.drawingBufferWidth,gl.drawingBufferHeight],gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER),calls:renderer.info.render.calls,items:interiors.ctxOf('home').home.furniture.list.length}
  }));
  const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:out+'/'+name+'.jpg',quality:89})};
  const go=async(x,z,yaw,y=12)=>page.evaluate(([x,z,yaw,y])=>__sevgi.interiors.teleportLocal({x,z,yaw,y}),[x,z,yaw,y]);
  let floorY=12;
  const walk=async(...points)=>console.log('walk',await page.evaluate(([points,floorY])=>{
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
      if(Math.hypot(x-a,z-b)>.22||Math.abs(p.y-floorY)>.14)throw Error('Blocked '+JSON.stringify({x,z,a,b,y:p.y}));
      if(room && interiors.ctxOf('home').home.roomAt(a,b)!==room)throw Error(room);
      path.push(room||[a.toFixed(1),b.toFixed(1)]);
    }return path;
  },[points,floorY]));
  const use=async id=>{
    try{await page.waitForFunction(id=>__sevgi.interact.options.some(o=>o.id===id),id,{timeout:15000,polling:100})}
    catch(e){console.log(id,await page.evaluate(()=>[__sevgi.player.state.position,__sevgi.interiors.interactions().map(s=>s.id),__sevgi.interact.options.map(s=>s.id)]));await shot('fail');throw e}
    await page.evaluate(id=>{__sevgi.interact.options.find(o=>o.id===id).run()},id);
    await page.waitForTimeout(1950);
  };
  if(process.env.FACE_ONLY){
    await go(11.4,-.48,0);
    await page.waitForTimeout(500);
    const camera=async (x,y,z,height)=>page.evaluate(([x,y,z,h])=>{
      const s=__sevgi,p=s.player.state.position;
      s.player.setYaw(0);
      const a={x:p.x-6000,y:12+h,z:p.z-6000};
      s.homeLife.debugView({x:a.x+x,y:12+y,z:a.z+z},a);
    },[x,y,z,height]);
    for(const [n,x,y,z,h] of [['face',.08,1.61,.50,1.57],['front',0,1.29,2.02,.98],['back',0,1.29,-2.1,.98],['left',-1.94,1.21,0,1.02],['right',1.94,1.21,0,1.02]]){
      await camera(x,y,z,h);
      await shot((process.env.FEMALE?'22-f-':'23-m-')+n);
    }
  }else if(process.env.CITY_ONLY){
    await page.evaluate(async()=>{await __sevgi.interiors.exit()});
    for(const [h,n] of [[13,'20-street'],[22,'21-windows']]){
      await page.evaluate(h=>{
        const s=__sevgi,d=s.world.city.doors.find(d=>d.id==='home');
        s.tod.setHour(h);
        s.player.teleport({x:d.x-7,y:.32,z:d.z+16});
        const p=(x,y,z)=>({x:d.x+x-6000,y,z:d.z+z-6000});
        s.homeLife.debugView(p(4,18,18),p(-6,16.4,0));
      },h);
      await page.waitForTimeout(1050);
      await shot(n);
    }
  }else if(process.env.VIEW_ONLY){
    await go(19,-2,1.57);
    for(const [h,k,look] of [[13,'17-yard',[42,2,-4]],[18.8,'18-sunset',[85,13,-21]],[22,'19-night',[48,3,-5]]]){
      await page.evaluate(([h,look])=>{
        __sevgi.tod.setHour(h);
        __sevgi.homeLife.debugView({x:19.72,y:13.72,z:-1.5},{x:look[0],y:look[1],z:look[2]});
      },[h,look]);
      await page.waitForTimeout(600);
      await shot(k);
    }
  }else if(process.env.SHOP_ONLY){
    const enter=async(id,x,y,z,yaw)=>page.evaluate(async args=>{
      const [id,x,y,z,yaw]=args;
      const i=__sevgi.interiors;
      await i.exit();
      if(!await i.enterAt(id,{x,z,y,yaw}))throw Error('no '+id);
      __sevgi.followCam.setBehind(yaw,.17);
    },[id,x,y,z,yaw]);
    await enter('market',0,0,-3.1,Math.PI);
    await shot('14-market');
    await go(.96,-3.7,Math.PI/2,0);
    await page.waitForTimeout(400);
    const apple=await page.evaluate(()=>__sevgi.interact.options.find(o=>o.label.includes('Olma'))?.id);
    assert.ok(apple,'fruit');
    await use(apple);
    await page.locator('.menu-item').first().click();
    await page.waitForTimeout(1400);
    await go(-2,-2.96,0,0);
    await use('spot-Kassa · savatni ko‘rish');
    await page.locator('.menu-items').getByText('Olma × 1').waitFor({timeout:3500});
    await shot('15-kassa');
    await page.locator('.menu-cancel').click();
    await enter('mall',-15,5,-18,Math.PI);
    await page.waitForTimeout(1200);
    await shot('16-furniture');
  }else if(process.env.FOOD_ONLY){
    await go(17.49,-9.4,Math.PI);
    await page.waitForTimeout(650);
    await page.evaluate(()=>{__sevgi.homeLife.debugView({x:16.52,y:13.44,z:-8.22},{x:17.27,y:12.96,z:-10.51})});
    await page.evaluate(()=>{__sevgi.interact.options.find(o=>o.id==='fridge').run()});
    await page.waitForSelector('.menu-modal',{timeout:5000});
    await shot('12-fridge-menu');
    await go(16.12,-9.17,Math.PI);
    await page.evaluate(()=>__sevgi.homeLife.debugView({x:17.08,y:13.41,z:-8.33},{x:17.28,y:13,z:-10.51}));
    await page.evaluate(()=>document.querySelector('.menu-modal').style.visibility='hidden');
    await shot('13-fridge');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(550);
    assert.equal(await page.evaluate(()=>__sevgi.interiors.ctxOf('home').home.state.fridge),false);
    assert.deepEqual(errors,[]);
  }else if(process.env.STAIRS_ONLY){
    await go(-5.13,-1.41,Math.PI,0);
    await shot('10-stairs');
    floorY=0;
    for(let i=1;i<=11;i++){
      floorY+=1.5;
      await walk([-5.13,-6.01],[-3.57,-6.01]);
      floorY+=1.5;
      await walk([-3.57,-1.54],[-5.13,-1.53]);
    }
    await page.evaluate(()=>__sevgi.followCam.setBehind(1.69,.14));
    await shot('11-top');
    for(let i=1;i<=11;i++){
      await walk([-3.57,-1.53]);
      floorY-=1.5;
      await walk([-3.57,-6.01],[-5.13,-6.01]);
      floorY-=1.5;
      await walk([-5.13,-1.53]);
    }
    assert.deepEqual(errors,[]);
  }else{
  if(!process.env.LIFT_ONLY){
  await shot('01-living');
  await walk([10.5,-.9,'living'],[10.5,-3],[7.5,-3,'hall']);
  await walk([7.5,-1.8]);
  await shot('03-hall');
  await use('door-bath');
  await walk([7.5,.43,'bath'],[6.61,.43],[6.61,1.38]);
  const view=async(p,q)=>page.evaluate(([a,b])=>__sevgi.homeLife.debugView(a&&{x:a[0],y:12+a[1],z:a[2]},b&&{x:b[0],y:12+b[1],z:b[2]}),[p,q]);
  await view([8.3,1.84,2.16],[6.48,1.29,1.26]);
  await shot('02-shower');
  await view(null,null);
  await walk([6.61,.35],[7.5,.35],[7.5,-4.17]);
  await use('door-bed');
  await walk([7.5,-6.56,'bed']);
  await walk([7.5,-3],[10.6,-3],[10.6,-.65],[15.54,-.65],[15.54,-4.0],[16.2,-4.05],[16.2,-6.3,'kitchen']);
  await walk([16.2,-4.06],[17.16,-4.06],[17.23,-3.18]);
  await use('door-balcony');
  await walk([18.94,-3.18,'balcony']);
  await go(7.5,-2.6,0);
  await view([6.26,1.74,-.84],[8.07,.98,1.12]);
  await shot('04-bath');
  await view(null,null);
  await go(7.18,-3,-Math.PI/2);
  await shot('05-locked');
  await use('door-apt');
  await walk([6,-3],[4.56,-3]);
  await page.waitForTimeout(1900);
  assert.equal(await page.evaluate(()=>__sevgi.interiors.ctxOf('home').home.state.doors.apt),0);
  await shot('06-landing');
  await use('door-apt');
  await walk([7.52,-3,'hall']);
  }
  await go(0,-6.91,Math.PI);
  await use('lift-call');
  await shot('07-lift');
  await walk([0,-7.24],[0,-9.18]);
  await page.evaluate(()=>__sevgi.followCam.setBehind(1.93,.19));
  await shot('08-cabin');
  const trip=async(n,keyboard)=>{
    await page.waitForFunction(()=>__sevgi.interact.options.some(a=>a.id==='lift-panel'));
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.menu-items',{timeout:3000});
    if(keyboard)await page.keyboard.press('Digit'+n);
    else await page.click('.menu-item[data-i="'+(n-1)+'"]');
    await page.waitForFunction(()=>__sevgi.interiors.lift.riding,null,{timeout:4300});
    await page.waitForTimeout(2350);
    const mid=await page.evaluate(()=>__sevgi.player.state.position.y);
    assert.ok(mid>0.2&&mid<11.8,'intermediate height '+mid);
    await page.waitForFunction(n=>__sevgi.interiors.lift.state.floor===n&&__sevgi.interiors.lift.state.open>.98&&!__sevgi.interiors.lift.riding,n,{timeout:8500});
    floorY=(n-1)*3;
    console.log('arrived',n,'intermediate y',mid);
  };
  await trip(1,true);
  await walk([0,-8.82],[0,-6.86]);
  await page.evaluate(()=>__sevgi.followCam.setBehind(0,.17));
  await shot('09-lobby');
  await walk([0,-9.1]);
  await trip(5,false);
  await walk([0,-8.82],[0,-6.65]);
  const fps=await page.evaluate(async()=>{const start=performance.now();let n=0;do{await new Promise(requestAnimationFrame);n++}while(performance.now()-start<2000);return Math.round(n*10000/(performance.now()-start))/10});
  console.log({fps,errors});
  assert.deepEqual(errors,[]);
  }
  assert.deepEqual(errors,[]);
} finally {clearTimeout(timer);await browser?.close();server.close()}
