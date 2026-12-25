import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {preview} from 'vite';
import {setTimeout as wait} from 'node:timers/promises';
const host='127.0.0.1',port=5173;
const python=resolve('.venv/Scripts/python.exe');
let child,web,active=false;
const close=async()=>{child?.kill();await web?.close()};
process.on('SIGINT',close);
process.on('SIGTERM',close);
process.on('exit',()=>child?.kill());
try {
  if(existsSync(python)&&!process.env.SEVGI_OFFLINE){
    child=spawn(python,['tests/dev_server.py'],{
      windowsHide:true,stdio:'inherit',
      env:{...process.env,PYTHONUTF8:'1',SEVGI_RADIO_DIR:process.env.SEVGI_RADIO_DIR||resolve('../private-radio')}
    });
    for(let i=0;i<60&&child.exitCode===null;i++){
      await wait(220);
      try{
        const r=await fetch('http://127.0.0.1:8765/openapi.json',{signal:AbortSignal.timeout(750)});
        if((await r.json()).info?.title==='Sevgi Shahri DEV'&&child.exitCode===null){active=true;break}
      }catch{}
    }
    if(!active)child.kill();
  }
  const url='http://'+host+':'+port+'/?q=low'+(active?'&dev=42':'');
  if(!active)console.log("Oflayn o'yin. Server, xarid va shaxsiy radio uchun INSTALL.bat kerak.");
  console.log(url);
  web=await preview({root:resolve('game'),configFile:false,envDir:false,build:{outDir:'dist-dev'},preview:{host,port,strictPort:true,open:process.env.SEVGI_NO_OPEN?false:url}});
  if(process.env.SEVGI_SMOKE){
    const r=await fetch(url);
    if(!r.ok||!(await r.text()).includes('Sevgi'))throw Error('index.html');
    console.log('HTTP',r.status);
    await close();
  }
}catch(e){await close();throw e}
