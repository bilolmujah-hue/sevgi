import { chal, liftMotor } from '../audio/tovush.js';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { naqshlar } from './naqsh.js';
import { createBuilder, materials, textPanel } from './builder.js';
import { showMenu, menuOpen } from '../ui/menu.js';
import { reachPoint } from './doors.js';

// Front opening faces +Z. Positions match game_lift.BUILDINGS after the interior offset.
export const LIFTS = {
  home: [0,-8,3,12,5],
  mall: [-8,-30,5,2,1],
  office: [6.25,-14,20,2,1],
};
const clamp = x=>Math.min(1,Math.max(0,x));
const smooth = x=>x*x*(3-2*x);

function display(){
  const panel=textPanel(' ',{w:.48,h:.205});
  const tex=panel.material.map, c=tex.image, g=c.getContext('2d');
  let prev='';
  function set(n,sign){
    const label=(sign>0?'↑ ':sign<0?'↓ ':'')+String(n).padStart(2,'0');
    if(label===prev)return;
    prev=label;
    g.fillStyle='#101820'; g.fillRect(0,0,c.width,c.height);
    g.font='bold 154px monospace';g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#f8c367';g.fillText(label,256,c.height/2+4);
    tex.needsUpdate=true;
  }
  return {panel,set};
}

function cabin(count,m,rank=0){
  const n=naqshlar();
  const group=new T.Group(), b=createBuilder(new T.Vector3());
  const lining=n.yongoq;
  b.box(n.polToq,0,-.11,-1.14,2.4,.11,2.28,{uv:1.2});
  b.box(n.polat,0,.0005,-.03,1.5,.006,.09);
  b.box(m.ceiling,0,2.4,-1.14,2.4,.12,2.28);
  b.box(lining,0,0,-2.26,2.4,2.4,.08,{uv:1.1});
  b.box(n.polat,0,1.0,-2.205,1.98,1.16,.03);
  // haqiqiy ko'zgu: faqat kabina ichida yoki eshik ochiqligida chiziladi
  const px=rank>=2?1024:rank===1?640:448;
  const mirror=new Reflector(new T.PlaneGeometry(1.92,1.1),{textureWidth:px,textureHeight:Math.round(px*.573),clipBias:.003,color:0x7f7f7f});
  mirror.position.set(0,1.58,-2.186);
  group.add(mirror);
  // shift: po'lat ramka va yumaloq chiroqlar
  b.box(n.polat,0,2.385,-1.14,1.3,.016,1.9);
  for(const x of [-.38,.38])for(const z of [-.55,-1.14,-1.73])b.add(n.yoruq,new T.CylinderGeometry(.07,.07,.012,20).translate(x,2.38,z));
  for (const e of [-1,1]){
    b.box(lining,e*1.17,0,-1.14,.08,2.4,2.28,{uv:1.1});
    b.box(n.polat,e*.966,0,-.048,.43,2.4,.035);
    for(const z of [-.76,-1.52])b.box(n.polat,e*1.127,0,z,.012,2.4,.026);
    b.box(m.metal,e*1.03,.91,-1.17,.047,.047,1.9);
    for(const z of [-.28,-2.04])b.box(m.metal,e*1.08,.895,z,.105,.06,.034);
    b.box(m.lampShade,e*.75,2.376,-1.14,.105,.025,2.1);
    b.box(n.polat,e*1.12,0,-1.14,.03,.13,2.25);
  }
  b.box(m.metal,0,.91,-2.1,2.08,.047,.047);
  b.box(n.polat,1.112,1.02,-.71,.03,1.02,.5);
  const buttons=[];
  for(let n=1;n<=count+2;n++){
    const button=textPanel(n>count?(n===count+1?'◀▶':'▶◀'):String(n),{w:.098,h:.081,bg:'#273540',fg:'#ffffff'});
    button.rotation.y=-Math.PI/2;
    button.position.set(1.086,1.125+.121*Math.floor((n-1)/3),-.85+((n-1)%3)*.14);
    buttons.push(button);
    group.add(button);
  }
  b.build(group);
  const light=new T.PointLight('#fff0cf',5.5,3.8,1.6);
  light.position.set(0,2.17,-1.05);
  return {group,buttons,light,mirror};
}

export function createLift({id,content,ctx,origin},player,avatar,getCoop,hud){
  const [x,z,step,count,first]=LIFTS[id],m=materials(),eshikMat=naqshlar().polat,{physics}=ctx;
  const shaft=new T.Group();
  shaft.position.set(x,0,z);
  content.add(shaft);
  const {group,buttons,light,mirror}=cabin(count,m,ctx.quality?.rank);
  // chiroq guruhdan tashqarida va doim "yoqilgan": soni o'zgarsa, sahnadagi hamma shader qayta tuzilib, o'yin qotadi
  shaft.add(group,light);
  const CHIROQ=light.intensity;
  const led=display();
  const insideDisplay=led.panel.clone();
  insideDisplay.position.set(0,2.27,-2.15);
  group.add(insideDisplay);
  const panelDisplay=led.panel.clone();
  panelDisplay.rotation.y=-Math.PI/2;
  panelDisplay.position.set(1.092,1.895,-.71);
  group.add(panelDisplay);
  const leaves=(root,depth)=>{
    return [-1,1].map(e=>{
      const leaf=new T.Mesh(new T.BoxGeometry(.748,2.39,.045),eshikMat);
      const edge=new T.Mesh(new T.BoxGeometry(.014,2.39,.05),m.darkMetal);
      edge.position.x=-e*.365;
      leaf.add(edge);
      leaf.position.set(e*.375,1.195,depth);
      root.add(leaf);
      return leaf;
    });
  };
  const inner=leaves(group,-.09);
  const landings=[];
  for(let floor=1;floor<=count;floor++){
    const y=(floor-1)*step, g=new T.Group();
    g.position.y=y;
    shaft.add(g);
    const display=led.panel.clone();
    display.position.set(0,2.61,.09);
    g.add(display);
    const button=new T.Mesh(new T.CylinderGeometry(.058,.058,.025,20).rotateX(Math.PI/2),m.gold);
    button.position.set(.99,1.21,.123);
    g.add(button);
    const b=createBuilder(new T.Vector3());
    for(const e of [-1,1]) b.box(m.darkMetal,e*.791,0,.058,.082,2.46,.08);
    b.box(m.darkMetal,0,2.39,.058,1.66,.063,.08);
    b.box(m.darkMetal,.99,1.04,.075,.16,.34,.058);
    b.build(g);
    const block=(dx,dy,dz,w,h,d)=>physics.addBox({x:origin.x+x+dx,y:y+dy,z:origin.z+z+dz},{x:w/2,y:h/2,z:d/2});
    block(0,-.065,-1.16,2.4,.13,2.32);
    block(0,2.47,-1.16,2.4,.14,2.32);
    block(0,1.2,-2.27,2.4,2.4,.1);
    for(const e of [-1,1])block(e*1.18,1.2,-1.16,.1,2.4,2.32);
    landings.push({floor,g,button,doors:leaves(g,.013),barrier:block(0,1.2,0,1.53,2.4,.12)});
  }
  let trip={start:first,to:first,at:0,ms:0,open:false};
  let offset=0, state={floor:first,open:0,busy:false},riding=false,press=null,lastSensor=0;

  let eshik=0, yurdi=false; // tovush uchun oldingi holat
  const joyi=new T.Vector3();
  const here=new T.Vector3(), armTarget=new T.Vector3();
  const now=()=>Date.now()+offset;
  const inCar=p=>Math.abs(p.x-x)<1.16 && p.z<z-.32 && p.z>z-2.35;
  function receive(event) {
    offset=event.now-Date.now();
    trip=event.trip;
  }
  function dispatch(op,floor){
    const coop=getCoop();
    if(coop?.roomId){
      coop.sendLift(id,op,floor);
      return;
    }
    if(state.busy&&op!=='sensor')return;
    const start=op==='sensor'?trip.start:trip.to;
    const to=op==='select'||op==='call'?floor:start;
    const moving=to!==start;
    trip={start,to,at:now()+(moving&&trip.open?850:0),ms:moving?5000+240*Math.abs(to-start):0,open:op!=='close'};
  }
  function touch(op,floor,object){
    if(press)return;
    press={op,floor,object,t:0,start:player.state.position.clone()};
  }
  async function choose(){
    if(menuOpen()||press||state.busy)return;
    const floors=Array.from({length:count},(_,i)=>({label:String(i+1),value:i+1,active:i+1===state.floor,
      key:i<9?'Digit'+(i+1):['Digit0','Minus','Equal'][i-9]}));
    const v=await showMenu({title:'Lift · '+state.floor+'-qavat',columns:3,keyboard:true,
      note:count>9?'1–9, 0, − va = tugmalari bilan qavatni tanlang':'Qavatni tanlang',
      items:[...floors,{label:'Ochish',value:'open',key:'KeyO'},{label:'Yopish',value:'close',key:'KeyC'}],cancel:'Ortga'});
    if(!v||state.busy||!inCar(here))return;
    const index=typeof v==='number'?v-1:v==='open'?count:count+1;
    touch(typeof v==='number'?'select':v,typeof v==='number'?v:state.floor,buttons[index]);
  }
  function interactions(p){
    if(press||state.busy||menuOpen())return [];
    if(inCar(p))return [{id:'lift-panel',label:'Lift · Qavat tanlash',run:choose}];
    const n=Math.round(p.y/step)+1;
    if(Math.abs(p.x-x)>1.65||Math.abs(p.z-z-.77)>1.02||!landings[n-1]||Math.abs(p.y-(n-1)*step)>1.2)return [];
    if(state.floor===n&&state.open>.95)return [];
    return [{id:'lift-call',label:'Liftni chaqirish',run:()=>touch('call',n,landings[n-1].button)}];
  }
  function update(dt,p){
    here.copy(p);
    if(press){
      const a=press;
      if (a.walking && (a.walkTime=(a.walkTime||0)+dt)<.87) a.start.copy(player.state.position);
      else a.t+=dt;
      a.object.getWorldPosition(armTarget);
      const pos=player.state.position;
      const angle=Math.atan2(armTarget.x-pos.x,armTarget.z-pos.z)-player.state.yaw;
      player.setYaw(player.state.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,dt*13));
      reachPoint(avatar(),armTarget,Math.sin(Math.PI*clamp(a.t/.47)));
      if(a.start.distanceTo(pos)>.32)press=null;
      else if(a.t>.47){dispatch(a.op,a.floor);chal('tugma',.5,armTarget);press=null}
    }
    const t=now(), {start,to,at,ms,open}=trip, age=t-at;
    const moving=ms>0 && age>=0 && age<ms,closing=age<0;
    const f=ms?start+(to-start)*smooth(clamp(age/ms)):to;
    const n=Math.round(f), y=(f-1)*step;
    const sensor=Math.abs(p.x-x)<1.08 && Math.abs(p.z-z)<.55 && Math.abs(p.y-y)<1.3;
    if(sensor && (closing || (!open && !moving)) && state.open>.05 && t-lastSensor>280){
      lastSensor=t;
      dispatch('sensor',start);
    }
    const goal=sensor&&state.open>.05&&!moving?1:(open && !closing && !moving?1:0);
    const yon=Math.sign(goal-state.open);
    joyi.set(origin.x+x,origin.y+y+1.4,origin.z+z);
    if(Math.abs(p.y-y)<2.2){
      if(yon&&yon!==eshik)chal('liftEshik',.5,joyi);
      if(yurdi&&!moving)chal('ding',.5,joyi);
    }
    eshik=yon;yurdi=moving;
    liftMotor(moving&&riding?Math.sin(Math.PI*clamp(age/ms))**.4:0);
    state.open=clamp(state.open+yon*dt/0.68);
    state.floor=n;
    state.busy=moving||closing;
    state.direction=state.busy?Math.sign(to-start):0;
    const door=smooth(state.open);
    if(moving && !riding && inCar(p) && Math.abs(p.y-(start-1)*step)<1.5){
      riding=true;
      player.setEnabled(false);
    }
    if(riding){
      player.ride(y);
      if(!moving){
        player.setEnabled(true);
        riding=false;
        hud.toast(to+'-qavat',1400);
      }
    }
    group.position.y=y+(moving?.012*Math.sin(age*.043)*Math.sin(Math.PI*age/ms):0);
    group.visible=riding || (Math.abs(p.y-y)<3 && p.z-z<5);
    light.intensity=group.visible?CHIROQ:0;
    light.position.y=group.position.y+2.17;
    mirror.visible=group.visible && (inCar(p) || (state.open>.04 && Math.abs(p.x-x)<4));
    led.set(n,state.direction);
    for(const [i,leaf] of inner.entries())leaf.position.x=(i?1:-1)*(.375+.756*door);
    for(const [i,b] of buttons.entries())b.material.color.set(press?.object===b||(i+1===to&&state.busy)?'#ffcd5b':'#ffffff');
    for(const l of landings){
      l.g.visible=Math.abs(p.y-l.g.position.y)<step*1.45;
      const width=l.floor===n&&!moving?door:0;
      for(let i=0;i<2;i++)l.doors[i].position.x=(i?1:-1)*(.375+.756*width);
      l.button.material=(press?.object===l.button||l.floor===to&&state.busy)?m.lampShade:m.gold;
      const closed=width<.93;
      if(closed!==l.barrier.isEnabled())l.barrier.setEnabled(closed);
    }
  }
  function approach(){
    if(!press||press.t>0)return null;
    const call=press.op==='call';
    const dx=x+(call?.83:.65)-here.x;
    const dz=z+(call?.57:-.8)-here.z;
    press.walking=Math.hypot(dx,dz)>.15;
    return press.walking?Math.atan2(dx,dz):null;
  }
  const ray=new T.Raycaster();
  function click(event,camera){
    if(press||menuOpen()||state.busy)return;
    const rect=event.target.getBoundingClientRect();
    ray.setFromCamera({x:2*(event.clientX-rect.left)/rect.width-1,y:1-2*(event.clientY-rect.top)/rect.height},camera);
    if(inCar(here)){
      const hit=ray.intersectObjects(buttons,false)[0];
      if(!hit||hit.distance>3.3)return;
      const i=buttons.indexOf(hit.object);
      touch(i<count?'select':i===count?'open':'close',i<count?i+1:state.floor,hit.object);
    }else{
      const hit=ray.intersectObjects(landings.filter(l=>l.g.visible).map(l=>l.button),false)[0];
      if(hit&&hit.distance<4)interactions(here)[0]?.run();
    }
  }
  return {interactions,update,receive,state,approach,click,get riding(){return riding},get ichida(){return inCar(here)}};
}
