import { API_URL, getSession } from '../net/api.js';
import { audio } from '../audio/index.js';
import { TRACKS } from './media.js';
import { showMenu } from '../ui/menu.js';

const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function createRadio({context,home,room,fail,hud}){
  let version=0,source=null,url=null,filter,el,clock=0,state=null,inside=false,refreshIn=0,level=.65;
  let button=null,requestId=0;
  let rtt=Infinity,warm=0; // server soati eng tez javobdan olinadi; kirgan zahoti bir necha marta aniqlanadi
  const time=()=>performance.now()/1000+clock;
  const position=()=>state.offset+(state.playing?Math.max(0,time()-state.stamp):0);
  const tracks=()=>[...TRACKS.map((t,i)=>({uid:String(i),title:t.label})),...(state?.songs||[])];
  const builtIn=()=>TRACKS[Number(state?.uid)]!=null;
  function stop(){
    version++;
    button?.remove();
    button=null;
    context().music.stop();
    el?.pause();
    if(url)URL.revokeObjectURL(url);
    url=null;
    source=null;
  }
  function blocked(){
    if(button)return;
    button=document.createElement('button');
    button.className='btn primary';
    button.textContent='Ovozni yoqish';
    button.style.cssText='position:absolute;top:12%;left:35%;pointer-events:auto';
    button.onclick=async()=>{await audio.ctx?.resume();play().catch(fail)};
    document.getElementById('hud').appendChild(button);
  }
  function align(){
    if(builtIn()){
      const at=context().music.position();
      if(at!=null&&Math.abs(at-position())>.1)context().music.play(Number(state.uid),position());
      return;
    }
    if(!el||!isFinite(el.duration)||!el.duration)return;
    const expected=position()%el.duration;
    if(Math.abs(el.currentTime-expected)> .1)el.currentTime=expected;
  }
  const endpoint=(suffix,params)=>API_URL+'/api/game/home/radio'+suffix+'?'+new URLSearchParams({home_id:home().id,room:room(),...params});
  const headers=()=>({Authorization:'Bearer '+getSession().token});
  async function play(){
    stop();
    if(!state?.playing||!inside)return;
    const v=version;
    if(!audio.ctx||audio.ctx.state!=='running'){blocked();return}
    if(builtIn()){
      context().music.play(Number(state.uid),position());
      source=state.uid;
      return;
    }
    const r=await fetch(endpoint('/file',{uid:state.uid}),{headers:headers(),cache:'no-store'});
    if(!r.ok)throw Error('Qo‘shiqni ochib bo‘lmadi');
    const blob=await r.blob();
    if(v!==version)return;
    if(!el){
      el=new Audio();
      el.loop=true;
      filter=audio.ctx.createBiquadFilter();
      filter.type='lowpass';
      audio.ctx.createMediaElementSource(el).connect(filter).connect(audio.bus('sfx')||audio.ctx.destination);
    }
    url=URL.createObjectURL(blob);
    el.src=url;
    el.onloadedmetadata=align;
    source=state.uid;
    try{await el.play();align()}catch(e){
      if(v===version){
        if(e.name==='NotAllowedError')blocked();
        else throw Error('Brauzer bu faylni o‘qiy olmadi');
      }
    }
  }
  async function sync(action,uid,file) {
    if(!home()||!getSession()?.token)return;
    const id=++requestId;
    const sent=performance.now()/1000;
    const r=await fetch(endpoint(file?'/file':'',file?{name:file.name}:action?{action,uid:uid||''}:{}),{
      method:file||action?'POST':'GET',headers:headers(),body:file||undefined,cache:'no-store'
    });
    const next=await r.json();
    if(id!==requestId)return;
    if(!r.ok){
      if(r.status===403||r.status===503){stop();state=null}
      if(r.status===503&&!action&&!file)return;
      throw Error(next.detail||'Radio bilan aloqa yo‘q');
    }
    const received=performance.now()/1000;
    const took=received-sent;
    if(took<=rtt+.02){rtt=took;clock=next.now-(sent+received)/2}
    else rtt+=.03; // eski o'lchov asta eskiradi
    const changed=next.stamp!==state?.stamp||next.owner!==state?.owner;
    state=next;
    refreshIn=warm++<4?1.2:12;
    if(changed||(!source&&state.playing&&!button))await play();
    else if(source)align();
  }
  function update(dt,active){
    if(!active){
      if(inside){stop();state=null;requestId++}
      inside=false;
      return;
    }
    if(!inside){inside=true;refreshIn=0;warm=0;rtt=Infinity}
    if((refreshIn-=dt)<=0){refreshIn=15;sync().catch(()=>{})}
  }
  function attenuation(v,wall){
    const vol=v*level*(wall?.33:1);
    if(el){el.volume=Math.min(1,vol);filter.frequency.value=wall?950:19000}
    if(source&&builtIn())context().music.setVolume(vol);
  }
  async function menu(){
    try{
      await sync();
      if(!state)return false;
      const list=tracks();
      const choice=await showMenu({title:'Radio',note:escape(list.find(s=>s.uid===state.uid)?.title||''),columns:2,items:[
        {label:state.playing?'Pauza':'Davom ettirish',value:state.playing?'pause':'resume'},
        {label:'Keyingi',value:'next'},
        {label:'Ovoz · '+Math.round(level*100)+'%',value:'volume'},
        {label:'Qo‘shiq qo‘shish',value:'add'},
        ...list.map(s=>({value:'play-'+s.uid,label:escape(s.title),active:s.uid===state.uid})),
        ...(state.owner===getSession().chatId&&state.songs.length?[{label:'Faylni o‘chirish',value:'delete'}]:[])
      ]});
      if(choice==='volume'){
        const n=await showMenu({title:'Shaxsiy ovoz balandligi',items:[0,20,40,65,80,100].map(n=>({label:n+'%',value:String(n)}))});
        if(n!==null)level=Number(n)/100;
      }else if(choice==='add'){
        const f=document.createElement('input');
        f.type='file';
        f.accept='.mp3,.m4a,.ogg';
        f.onchange=()=>{
          const song=f.files?.[0];
          if(!song)return;
          if(song.size>15*1024*1024)return hud.toast('15 MB dan kichik fayl tanlang',2500);
          sync(null,null,song).then(()=>hud.toast('Qo‘shiq saqlandi',2200)).catch(fail);
        };
        f.click();
      }else if(choice==='delete'){
        const key=await showMenu({title:'Kutubxonadan o‘chirish',items:state.songs.map(s=>({label:escape(s.title),value:s.uid}))});
        if(key&&await showMenu({title:'Bu nusxa o‘chirilsinmi?',items:[{label:'Ha, o‘chirish',value:'yes'}]}))await sync('remove',key);
      }else if(choice?.startsWith('play-'))await sync('play',choice.slice(5));
      else if(choice)await sync(choice);
      return true;
    }catch(e){fail(e);return true}
  }
  return {sync,update,attenuation,menu,get enabled(){return !!state},
    /** Sinov uchun: hozir haqiqatan yangrayotgan joy (soniya) va kutilgan joy */
    status:()=>state&&{uid:state.uid,playing:state.playing,songs:state.songs.length,blocked:!!button,duration:builtIn()?null:el?.duration,
      expected:position(),at:source==null?null:builtIn()?context().music.position():el?.currentTime,paused:builtIn()?!source:!!el?.paused}};
}
