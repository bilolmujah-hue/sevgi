import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Yigma } from '../world/city/jihoz.js';
import plan from './products.json' with { type: 'json' };

const shared=new Map();
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.57});
export function produce(key){
  if(shared.has(key))return shared.get(key).clone();
  const g=new Yigma();
  const piece=(path,col,x=0,y=0,z=0)=>g.aylanma('food',path,16,col,[x,y,z]);
  const oval=(x,y,z,rx,ry,rz,col)=>g.qosh('food',new T.SphereGeometry(1,12,9).scale(rx,ry,rz).translate(x,y,z),col);
  const soft=(w,h,d,y,r,col)=>g.qosh('food',new RoundedBoxGeometry(w,h,d,2,r).translate(0,y,0),col);
  switch(key){
    case 'sut':case 'yog':{
      const milk=key==='sut';
      piece([[0,0],[.044,.002],[.047,.014],[.047,.175],[.042,.2],[.023,.217],[.023,.241],[0,.242]],milk?'#fff9de':'#edae1d');
      piece([[.048,.065],[.048,.145]],milk?'#518eb5':'#396a31');
      piece([[.025,.23],[.025,.255],[0,.255]],milk?'#275484':'#ecbd26');
      oval(0,.106,.048,.019,.024,.003,'#faf3da');
      break;
    }
    case 'tuxum':
      soft(.19,.035,.137,.018,.012,'#b2b6a0');
      for(const x of [-.059,0,.059])for(const z of [-.033,.033])oval(x,.052,z,.026,.036,.026,'#fff1dd');
      break;
    case 'un':case 'guruch':
      soft(.148,.201,.11,.101,.028,key==='un'?'#efe6c7':'#eee3c5');
      soft(.15,.058,.114,.109,.015,key==='un'?'#4d959b':'#99392f');
      soft(.149,.018,.043,.205,.007,'#a69168');
      break;
    case 'gosht':
      soft(.204,.043,.138,.023,.019,'#efdfc1');
      oval(0,.059,0,.094,.031,.06,'#b13a34');
      oval(.03,.087,0,.023,.006,.019,'#f6c1a2');
      break;
    case 'sabzi':
      for(const x of [-.063,0,.063]){
        piece([[0,.002],[.028,.172],[.025,.189],[0,.197]],'#ee7b20',x);
        oval(x,.21,0,.012,.044,.012,'#488547');
      }break;
    default:
      for(let i=0;i<4;i++){
        const x=i===3?0:[-.048,.048,0][i],z=i===2?-.044:.027,y=i===3?.122:.048;
        oval(x,y,z,.048,.049,.046,{piyoz:'#e4bd75',kartoshka:'#bc925b',olma:'#c73d2f'}[key]);
        if(key!=='kartoshka')oval(x,y+.05,z,.005,.017,.005,'#604328');
        if(key==='olma')oval(x+.016,y+.059,z,.02,.006,.011,'#659333');
      }
  }
  const obj=new T.Mesh(g.tayyor().get('food'),material);
  obj.name=key;
  shared.set(key,obj);
  return obj.clone();
}

export function fillFridge(group, fridge, y, m){
  const food=new Map();
  for(let i=0;i<4;i++){
    const shelf=new T.Mesh(new T.BoxGeometry(.698,.015,.58),m.glass);
    shelf.position.set(fridge.x,y+.245+i*.394,fridge.z);
    group.add(shelf);
  }
  Object.keys(plan.goods).forEach((key,i)=>{
    const obj=produce(key);
    obj.position.set(fridge.x+(i%3-1)*.214,y+.253+Math.floor(i/3)*.394,fridge.z+.135);
    group.add(obj);
    food.set(key,obj);
  });
  const set=stock=>{for(const [key,item] of food)item.visible=(stock?.[key]||0)>0};
  set(plan.initial);
  return set;
}

export function shoppingBag(){
  const y=new Yigma();
  y.quti('bag',[0,-.252,0],[.147,.272,.293],'#b88c54');
  for(const e of [-1,1]){
    y.quti('bag',[e*.075,-.236,0],[.004,.077,.29],'#386f60');
    y.truba('bag',[[e*.062,-.12,-.084],[e*.012,0,-.044],[e*.012,0,.044],[e*.062,-.12,.084]].map(v=>new T.Vector3(...v)),.007,'#937340');
  }
  return new T.Mesh(y.tayyor().get('bag'),material);
}
