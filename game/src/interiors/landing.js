import * as T from 'three';
import {createBuilder, materials, ceilingLamp, textPanel, windowPane} from './builder.js';

function sign(group, label, x, y, z, yaw, w, h, bg='#233b3d'){
  const obj=textPanel(label,{w,h,bg,fg:'#ffebbf'});
  obj.position.set(x,y,z);
  obj.rotation.y=yaw;
  group.add(obj);
}

function neighbour(b,g,m,x,y,z,side,n){
  const box=(mat,u,v,d,w,h,t)=>b.box(mat,x+(side?-d:u),y+v,z+(side?u:-d),side?t:w,h,side?w:t);
  box(m.wood,0,.005,.032,.99,2.16,.064);
  for(const e of [-1,1]){
    box(m.woodLight,e*.511,0,.06,.071,2.24,.068);
    box(m.woodLight,e*.383,.135,.069,.026,1.9,.016);
  }
  for(const v of [.135,.85,2.01,2.18])box(m.woodLight,0,v,.071,v>2.15?1.1:.79,.041,.022);
  box(m.gold,.32,.91,.084,.07,.235,.027);
  box(m.darkMetal,.32,.96,.101,.014,.036,.009);
  box(m.gold,.32,1.08,.122,.036,.034,.08);
  box(m.gold,.255,1.08,.158,.155,.034,.031);
  box(m.carpet,0,.002,.46,1.1,.011,.64);
  sign(g,String(n),x-(side?.094:0),y+1.61,z-(side?0:.094),side?-Math.PI/2:Math.PI,.223,.141);
}

function stairs(b,m,y,last){
  // 2 x 9 pog'ona, ko'tarilish 1.5 + 1.5 m. Kapsula uchun silliq qiya sirt.
  const rise=1.5,run=3.06,top=-2.3,back=top-run;
  b.solid(-2.824,y,-4.52,.065,2.98,4.44);
  b.box(m.wallCream,-2.82,y,-4.52,.073,2.99,4.43);
  b.box(m.wallWhite,-4.4,y,-6.75,3.2,3,.1,{solid:true});
  b.solid(-4.34,y,-3.83,.08,3,3.06);
  if(last){
    // O'n birinchi qavatdan chiqayotgan kishining boshi ustida ochiq joy qoldiramiz.
    b.solid(-5.15,y,-2.32,1.58,1,.06);
    b.box(m.woodLight,-5.15,y+.97,-2.32,1.58,.064,.064);
    for (let i=0;i<9;i++) b.box(m.darkMetal,-5.87+.18*i,y,-2.32,.03,.98,.03);
    return;
  }
  b.box(m.tileWhite,-4.39,y+1.34,back-.67,3.1,.16,1.34,{solid:true,uv:2});
  for(let i=0;i<2;i++){
    const x=i?-3.59:-5.14, sign=i?-1:1;
    const mid=y+rise*(i+.5), angle=sign*Math.atan2(rise,run);
    const length=Math.hypot(run,rise);
    b.ramp(x,mid-.106,top-run/2,.754,.093,length/2,angle);
    const railX=x+sign*.733;
    for(let k=0;k<9;k++){
      const z=top-(k+.5)*run/9;
      const h=y+(i?3-k/6:(k+1)/6);
      b.box(m.tileWhite,x,h-.22,z,1.532,.22,.34,{uv:2});
      b.box(m.metal,x,h-.024,z+sign*.16,1.526,.024,.029);
      b.box(m.darkMetal,railX,h-.02,z,.025,.946,.025);
    }
    for(const [a,dy,w,mat] of [[x,-.185,1.514,m.wallWhite],[railX,.99,.06,m.woodLight]]){
      const geom=new T.BoxGeometry(w,w>1?.11:.065,length);
      geom.rotateX(angle).translate(a,mid+dy,top-run/2);
      b.add(mat,geom);
    }
  }
  if(!y)b.box(m.wallWhite,-3.59,0,-2.34,1.49,2.97,.08,{solid:true});
}

function lobby(b,g,m){
  b.box(m.glass,0,0,.012,1.62,2.38,.055,{solid:true});
  windowPane(b,0,0,.014,1.6,2.35,Math.PI);
  for(const x of [-.81,0,.81])b.box(m.darkMetal,x,0,-.056,.063,2.43,.082);
  for(const y of [.03,.41,2.33])b.box(m.darkMetal,0,y,-.054,1.71,.061,.085);
  for(const x of [-.135,.135])b.box(m.gold,x,.86,-.14,.033,.52,.041);
  b.box(m.black,1.08,1.13,-.096,.195,.36,.075);
  for(let j=0;j<12;j++)b.box(m.metal,1.03+j%3*.05,1.17+Math.floor(j/3)*.048,-.139,.035,.032,.016);
  b.box(m.lampShade,1.08,1.39,-.135,.14,.043,.02);
  b.box(m.carpet,0,.002,-.89,2.43,.014,1.2);
  for(let j=0;j<48;j++){
    const x=2.25+j%8*.41,y=.67+.21*Math.floor(j/8);
    b.box(m.darkMetal,x,y,-.146,.398,.2,.174);
    b.box(m.metal,x,y+.138,-.239,.275,.024,.026);
    b.box(m.white,x-.045,y+.041,-.237,.114,.041,.015);
    b.box(m.gold,x+.132,y+.047,-.237,.036,.036,.017);
  }
  sign(g,'POCHTA',3.66,2.16,-.09,Math.PI,1.13,.28);
  b.box(m.wood,-1.97,1.02,-.124,1.41,1.21,.092);
  for(let i=0;i<6;i++){
    const x=-2.404+i%3*.425,y=1.108+Math.floor(i/3)*.441;
    b.box(m.white,x,y,-.177,.351,.384,.009);
    for(let k=0;k<6;k++)b.box(m.metal,x,y+.046+.046*k,-.186,.238+.048*Math.sin(i*k),.009,.004);
  }
  sign(g,"E'LONLAR",-1.97,2.113,-.18,Math.PI,1.15,.193);
  for(const x of [-1.44,1.69]){
    const pot=new T.CylinderGeometry(.249,.18,.55,20);
    b.add(m.woodLight,pot.translate(x,.277,-.49));
    for(let i=0;i<19;i++){
      const a=i*2.4,r=.142+.086*Math.cos(i);
      const leaf=new T.SphereGeometry(1,6,5).scale(.07,.422+.083*Math.sin(i),.041);
      leaf.rotateZ(r*2.86).rotateY(a).translate(x-r*Math.cos(a),.773+.16*Math.cos(i),-.49+r*Math.sin(a));
      b.add(m.plant,leaf);
    }
    b.solid(x,0,-.49,.462,.811,.452);
  }
}

export function buildLandings(scene,origin,physics){
  const m=materials(), levels=[];
  for(let f=1;f<=12;f++){
    const b=createBuilder(origin),g=new T.Group(),y=(f-1)*3;
    levels.push(g);
    const holes=[{side:'s',at:6,w:1.5,h:2.4},{side:'w',at:2.14,w:1.43,h:1.56,y:1.22}];
    if(f===1)holes.push({side:'n',at:6,w:1.62,h:2.4});
    if(f===5)holes.push({side:'e',at:5,w:1,h:2.15});
    b.room(-6,6,-8,0,{y0:y,h:3,ceil:null,wall:m.wallWhite,holes});
    for(const [x0,x1,z0,z1] of [[-2.8,6,-8,0],[-6,-2.8,-2.3,0],[-6,-2.8,-8,-6.75]]){
      b.box(m.marble,(x0+x1)/2,y-.15,(z0+z1)/2,x1-x0,.15,z1-z0,{solid:true,uv:2.6});
      b.box(m.ceiling,(x0+x1)/2,y-.161,(z0+z1)/2,x1-x0,.011,z1-z0);
    }
    if(f===1)b.box(m.tileWhite,-4.4,-.15,-4.525,3.2,.15,4.45,{solid:true,uv:2});
    if(f===12)b.box(m.ceiling,0,y+3,-4,12,.13,8,{solid:true});
    windowPane(b,-6,y+1.22,-5.86,1.43,1.56,Math.PI/2);
    b.solid(-6,y+1.22,-5.86,.12,1.56,1.43);
    b.box(m.white,-5.97,y+1.22,-5.86,.126,1.56,.042);
    stairs(b,m,y,f===12);
    for(const e of [-1,1]){
      for(const [yy,h,mat] of [[0,.12,m.darkMetal],[.12,.86,m.woodLight],[.98,.04,m.gold]]){
        b.box(mat,e*3.46,y+yy,-7.919,4.94,h,.036);
        for (const [a,bz] of (f===5?[[-7.93,-3.55],[-2.45,-.11]]:[[-7.93,-.11]]))
          b.box(mat,5.919,y+yy,(a+bz)/2,.032,h,bz-a);
      }
      ceilingLamp(b,e*1.67,-3.82,y+2.86);
    }
    if(f===1)lobby(b,g,m);
    else{
      neighbour(b,g,m,5.895,y,-5.67,true,(f-1)*4+1);
      if(f!==5)neighbour(b,g,m,5.895,y,-3,true,(f-1)*4+2);
      for(const e of [-1,1])neighbour(b,g,m,1.41+e*2.1,y,-.061,false,(f-1)*4+(e<0?3:4));
    }
    sign(g,f+'-qavat',-1.77,y+1.87,-7.91,0,1.225,.454);
    sign(g,'Zina  ↗',-2.77,y+1.6,-3.46,Math.PI/2,.82,.27);
    if(f===5)b.box(m.carpet,5.43,y+.002,-3,.74,.011,1.21);
    b.build(g);b.colliders(physics);
    scene.add(g);
  }
  return y=>{
    const current=Math.max(0,Math.min(11,Math.round(y/3)));
    for(let i=0;i<levels.length;i++) levels[i].visible=Math.abs(i-current)<=1;
  };
}
