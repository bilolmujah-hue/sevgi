import { chal } from '../audio/tovush.js';
import * as T from 'three';
import { createBuilder, materials, textPanel } from './builder.js';
import { roomAt } from '../home/shell.js';

// Eshik faqat o'zi bog'laydigan xonalardan taklif qilinadi (null — podyezd yo'lagi)
const SIDES = { apt: ['hall', null], bath: ['hall', 'bath'], bed: ['hall', 'bed'], balcony: ['living', 'balcony'] };

const DOORS = [
  ['apt', '18-xonadon', 6, -3, true, 1, 2.14],
  ['bath', 'Hammom', 7.5, -1, false, 1.04, 2.14],
  ['bed', 'Yotoqxona', 7.5, -5, false, 1.04, 2.14],
  ['balcony', 'Balkon', 18, -3.2, true, 1, 2.43],
];
const ease = t => t*t*(3-2*t);
const clamp = t => Math.min(1,Math.max(0,t));

export function reachPoint(character,target,amount,force){
  const rig = character?.alive;
  if (!rig?.reach || amount < .01) return;
  const right=rig.right(new T.Vector3());
  const side=force || (target.clone().sub(character.root.position).dot(right)>0?'Right':'Left');
  const forward=rig.fwd(new T.Vector3());
  const pole=right.multiplyScalar(side==='Right' ? .62 : -.62).setY(-1);
  rig.reach(side,target.clone().addScaledVector(forward,-.09),pole,amount);
  rig.orientHand(side,forward,new T.Vector3(0,-1,0),amount);
  rig.hands[side].want=.53*amount;
}

// Mahalliy +X eshik eni bo'ylab. Ichki surilma tabaqalar devor ichiga ketadi.
export function apartmentDoors({content,origin,ctx}, player, avatar, partner, access, toast) {
  const home=ctx.home, y=home.ay, m=materials();
  const local=new T.Vector3(), other=new T.Vector3(), knob=new T.Vector3(), joyi=new T.Vector3();
  const frame=new T.Group();
  content.add(frame);
  const fixed=createBuilder(origin);
  const doors=DOORS.map(([id,name,x,z,vertical,w,h])=>{
    const apt=id==='apt', glass=id==='balcony';
    const mount=new T.Group(), leaf=new T.Group();
    frame.add(mount);
    mount.position.set(x,y,z);
    mount.rotation.y=vertical?-Math.PI/2:0;
    mount.add(leaf);
    leaf.position.x=-w/2;
    const body=createBuilder(origin);
    const paint=apt?m.wood:glass?m.darkMetal:m.wallCream;
    if (!glass) body.box(paint,w/2,.01,0,w-.012,h-.012,.055);
    else {
      body.box(m.glass,w/2,.04,0,w-.08,h-.08,.014);
      for(const u of [.025,w-.025])body.box(paint,u,.01,0,.05,h,.05);
      for(const v of [.015,.81,h-.055])body.box(paint,w/2,v,0,w,.05,.05);
    }
    for(const e of [-1,1]){
      if(!glass){
        for(const v of [.16,.87,1.03,h-.17])body.box(apt?m.woodLight:m.white,w/2,v,e*.034,w-.22,.024,.018);
        for(const u of [.12,w-.12])body.box(apt?m.woodLight:m.white,u,.16,e*.034,.023,h-.3,.018);
      }
      body.box(m.gold,w-.17,.91,e*.04,.076,.23,.024);
      body.box(m.darkMetal,w-.17,.96,e*.056,.015,.036,.01);
      body.box(m.gold,w-.17,1.065,e*.072,.036,.038,.068);
      body.box(m.gold,w-.235,1.068,e*.11,.157,.033,.028);
      if(apt){
        const number=textPanel('18',{w:.19,h:.125,bg:'#362821',fg:'#ffe5a3'});
        number.position.set(w/2,1.65,e*.042);
        number.rotation.y=e<0?Math.PI:0;
        leaf.add(number);
      }
      const a=(w/2+.037)*e;
      fixed.box(paint,x+(vertical?0:a),y,z+(vertical?a:0),vertical?.17:.072,h+.065,vertical?.072:.17);
    }
    fixed.box(paint,x,y+h,z,vertical?.17:w+.15,.07,vertical?w+.15:.17);
    body.build(leaf);
    const key=new T.Group();
    if(apt){
      const stem=new T.Mesh(new T.BoxGeometry(.012,.014,.09),m.gold);
      const bow=new T.Mesh(new T.TorusGeometry(.027,.006,6,16),m.gold);
      bow.position.z=.05;
      key.add(stem,bow);
      leaf.add(key);
      key.visible=false;
    }
    const col=ctx.physics.addBox({x:origin.x+x,y:y+h/2,z:origin.z+z},{x:vertical?.039:w/2,y:h/2,z:vertical?w/2:.039});
    const axes=p=>vertical?[p.z-z,x-p.x]:[p.x-x,p.z-z];
    return {id,name,apt,leaf,key,col,axes,w,h,x,z,vertical,mount,t:0,elapsed:0,prev:false,hold:0,sign:1};
  });
  fixed.build(frame);
  let active=null;
  function set(d,sign) {
    home.apply({doors:{[d.id]:sign}});
  }
  function interactions(p){
    if(Math.abs(p.y-y)>1.25||active)return [];
    let best=null;
    const room=roomAt(p.x,p.z), yaw=player.state.yaw;
    for(const d of doors){
      const [u,v]=d.axes(p);
      if(Math.abs(u)>.88||Math.abs(v)>1.7||!SIDES[d.id].includes(room))continue;
      const dx=d.x-p.x,dz=d.z-p.z,far=Math.hypot(dx,dz);
      const facing=(dx*Math.sin(yaw)+dz*Math.cos(yaw))/Math.max(.001,far);
      if(far>.8&&facing<-.1)continue; // orqadagi eshik
      const distance=Math.hypot(u-.28,v)-.73*facing;
      if (!best || distance<best.distance)best={d,distance,v};
    }
    if(!best)return [];
    const {d,v}=best;
    const open=!!home.state.doors[d.id];
    if(open && d.apt)return [];
    const label=d.apt?(v>0?'18 · Kalit bilan ochish':'18 · Tashqariga chiqish'):d.name+(open?' · Yopish':' · Ochish');
    const anchor=new T.Vector3(d.x,y+1.15,d.z).add(origin);
    return [{id:'door-'+d.id,label,anchor,run:()=>{
      if(d.apt&&!access())return toast('Xonadon qulflangan',1700);
      if(open){if(!occupied(d))set(d,0);else toast("Eshik oldidan uzoqlashing",1600);return}
      const side=v>=0?1:-1;
      active={d,side,time:0,start:player.state.position.clone()};
      if(d.apt)chal('kalit',.5,anchor);
      // Tashqariga ochiluvchi tabaqa doim odamning qarshi tomoniga buriladi.
      d.sign=side;
    }}];
  }
  function near(d,p){
    if(Math.abs(p.y-y)>1.9)return false;
    const [u,v]=d.axes(p);
    return Math.abs(u)<d.w/2+.34 && (Math.abs(v)<.52 || (d.apt && v*d.sign<0 && Math.abs(v)<1.32));
  }
  function occupied(d){
    return near(d,local)||(partner()?.root.visible && near(d,other));
  }
  function update(dt,p){
    local.copy(p);
    const buddy=partner();
    if(buddy)other.copy(buddy.root.position).sub(origin);
    frame.visible=Math.abs(p.y-y)<4.6;
    if(active){
      const a=active,d=a.d;
      if (a.walking && (a.walkTime=(a.walkTime||0)+dt)<.85) a.start.copy(player.state.position);
      else a.time+=dt;
      if(a.start.distanceTo(player.state.position)>.32||Math.abs(p.y-y)>1.4)active=null;
      else{
        d.leaf.localToWorld(knob.set(d.w-.2,1.04,.094*a.side));
        const angle=Math.atan2(knob.x-player.state.position.x,knob.z-player.state.position.z)-player.state.yaw;
        player.setYaw(player.state.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*Math.min(1,14*dt));
        const weight=Math.sin(Math.PI*clamp(a.time/.58));
        reachPoint(avatar(),knob,weight);
        if(d.apt){
          d.key.visible=a.time<.48;
          d.key.position.set(d.w-.17,.974,a.side*.09);
          d.key.rotation.set(0,a.side>0?0:Math.PI,weight*1.6);
        }
        if(a.time>.39&&!a.sent){set(d,a.side);a.sent=true}
        if(a.time>.57)active=null;
      }
      if(!active)d.key.visible=false;
    }
    for(const d of doors){
      const requested=home.state.doors[d.id], open=!!requested && (!d.apt||access());
      if(open&&!d.prev){
        d.hold=3.2;d.sign=requested<0?-1:1;
      }
      if(open!==d.prev && frame.visible)chal(d.apt?(open?'ochil':'yopil'):'sur',d.apt?.8:.85,joyi.set(d.x,y+1,d.z).add(origin));
      d.prev=open;
      const blocked=occupied(d);
      if(open&&d.apt){
        d.hold=blocked?1.1:d.hold-dt;
        if(d.hold<=0)set(d,0);
      }
      if(!open&&d.t===0)continue;
      const wanted=open || (blocked&&d.t>0);
      d.t=clamp(d.t+(wanted?1:-1)*dt*2.1);
      const t=ease(d.t);
      if(d.apt)d.leaf.rotation.y=d.sign*t*1.55;
      else d.leaf.position.x=-d.w/2+(d.id==='balcony'?1:-1)*d.w*t;
      d.col.setEnabled(t<.93);
      if(open && d.t<.46 && buddy?.root.visible && !active && other.distanceTo(d.mount.position)<1.55){
        d.leaf.localToWorld(knob.set(d.w-.2,1.04,.09*d.sign));
        reachPoint(buddy,knob,1-d.t/.46);
      }
    }
  }
  function approach() {
    if (!active || active.time>0) return null;
    const {d,side}=active;
    const dest=d.mount.localToWorld(new T.Vector3(.14,0,side*.48));
    const dx=dest.x-player.state.position.x,dz=dest.z-player.state.position.z;
    active.walking=Math.hypot(dx,dz)>.14;
    return active.walking?Math.atan2(dx,dz):null;
  }
  return {interactions,update,doors,approach};
}
