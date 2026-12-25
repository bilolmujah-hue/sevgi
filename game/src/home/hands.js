import * as T from 'three';
import { reachPoint } from '../interiors/doors.js';

export function homeHands(player,avatar,coop,inside) {
  let task,other;
  const send=(data)=>coop?.sendHome({k:'hand',...data});
  const begin=(target,run,both=false)=>{
    if(task)return;
    task={target,run,both,wait:0,t:0};
  };
  function approach(moving) {
    if(!task)return null;
    if(moving||!inside()){
      if(task.t)send({stop:true});
      task=null;
      return null;
    }
    if(task.t||task.wait>=.62)return null;
    const d=task.target.clone().sub(player.state.position);
    if(Math.hypot(d.x,d.z)>.65)return Math.atan2(d.x,d.z);
    return null;
  }
  function pose(a,who,dt) {
    a.t+=dt;
    const w=Math.min(1,a.t*4,Math.max(0,(.79-a.t)*4));
    if(!a.both)return reachPoint(who,a.target,w);
    for(const s of [-1,1]){
      const pos=a.target.clone();
      pos.z+=s*(.075+T.MathUtils.smoothstep(a.t,.23,.69)*.41);
      reachPoint(who,pos,w);
    }
  }
  function update(dt) {
    if(other){
      if(inside())pose(other,coop?.partner?.character,dt);
      if(!inside()||other.t>=.79)other=null;
    }
    if(!task)return;
    const d=task.target.clone().sub(player.state.position);
    if(!inside()){task=null;return}
    if(!task.t && task.wait<.62 && Math.hypot(d.x,d.z)>.65){task.wait+=dt;return}
    if(!task.t){
      if(Math.hypot(d.x,d.z)>1.15){task=null;return}
      send({xyz:task.target.toArray(),both:task.both});
    }
    const delta=Math.atan2(d.x,d.z)-player.state.yaw;
    player.setYaw(player.state.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*16));
    pose(task,avatar(),dt);
    if(task.t>.29 && task.run){
      const act=task.run;
      task.run=null;
      act();
    }
    if(task?.t>=.79)task=null;
  }
  function receive(msg) {
    other=null;
    if(!inside()||msg.stop||!Array.isArray(msg.xyz)||msg.xyz.length!==3||!msg.xyz.every(Number.isFinite))return;
    const target=new T.Vector3().fromArray(msg.xyz);
    const pos=coop?.partner?.character?.root.position;
    if(pos && pos.distanceTo(target)<3)other={target,both:!!msg.both,t:0};
  }
  return {begin,approach,update,receive,get active(){return !!task}};
}
