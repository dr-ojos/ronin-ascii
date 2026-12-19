import { player, state } from './state';
import { MAP_DESTINATIONS } from './map';
import { forEachTraveler, travelerOffer } from './travelers';
import { travelerIcon } from './traveler-icons';
import { placeCoin, type Barrier, type Point } from './traveler-pins';
import type { travelerStock } from './traveler-gear';
import './traveler-map.css';

type Stock = ReturnType<typeof travelerStock>;
type Project = (x:number,z:number)=>[number,number];
const layer=document.createElement('div');
layer.id='traveler-map';
const tip=document.createElement('aside');
tip.id='traveler-tip';
tip.setAttribute('role','tooltip');
tip.hidden=true;
layer.append(tip);
document.body.append(layer);

const coins=new Map<Stock,HTMLElement>();
let hovered:HTMLElement | undefined;
let miniLeft=0, tipWidth=0, tipHeight=0;
let labels:DOMRect[]=[];
function dismiss() {
  hovered=undefined;
  tip.hidden=true;
}
export function hideTravelerMap() {
  if (layer.hidden) return;
  layer.hidden=true;
  dismiss();
}

function positionTip(x:number,y:number) {
  const bottom=innerHeight-(state.bigMap ? 82 : 8);
  const top=Math.max(state.bigMap ? 40 : 8,Math.min(bottom-tipHeight,y-tipHeight/2));
  // Keep the entire minimap readable. On the big map prefer the side clear of torii labels.
  const left=x-tipWidth-17, right=x+17;
  const fits=(a:number)=>a>=8 && a+tipWidth<=innerWidth-8;
  const clear=(a:number)=>!labels.some(b=>a+tipWidth>b.left && a<b.right && top+tipHeight>b.top && top<b.bottom);
  const choices=state.bigMap ? [right,left] : [miniLeft-tipWidth-12,left];
  const best=choices.find(a=>fits(a) && clear(a)) ?? choices.find(fits) ?? 8;
  tip.style.left=best+'px';
  tip.style.top=top+'px';
}

function makeCoin(stock:Stock, weaponType:string) {
  const coin=document.createElement('span');
  coin.className='traveler-coin';
  coin.setAttribute('role','img');
  const {traveler,weapon,armor}=stock;
  coin.setAttribute('aria-label',traveler+' · '+weapon.name+' · '+armor.name);
  coin.onmouseenter=()=>{
    hovered=coin;
    const entry=(item:typeof weapon|typeof armor, type:string)=>{
      const {owned,label}=travelerOffer(item);
      const cost=owned ? 'En tu poder' : item.price.toLocaleString('es-CL')+' mon';
      return `<div><img alt="" src="${travelerIcon(item)}"><span><b>${label}</b><small>${type} · ${cost}</small></span></div>`;
    };
    tip.innerHTML=`<strong>${traveler}</strong><small>Legendarias exclusivas</small>`+
      entry(weapon,weaponType)+
      entry(armor,'Armadura');
    tip.hidden=false;
    tipWidth=tip.offsetWidth;
    tipHeight=tip.offsetHeight;
    const rect=coin.getBoundingClientRect();
    positionTip(rect.left+rect.width/2,rect.top+rect.height/2);
  };
  coin.onmouseleave=()=>{ if (hovered===coin) dismiss(); };
  layer.append(coin);
  coins.set(stock,coin);
  return coin;
}

export function drawTravelerMap(ctx:CanvasRenderingContext2D, project:Project, width:number, height:number,
    big:boolean, visible:(x:number,z:number)=>boolean) {
  if (!state.playing || state.menu || state.dead || state.inDungeon || state.photo || big!==state.bigMap) return;
  const radius=big ? 9 : 8;
  const canvas=ctx.canvas;
  const rect=big ? null : canvas.getBoundingClientRect();
  const left=rect ? rect.left+canvas.clientLeft : (innerWidth-width)/2;
  const top=rect ? rect.top+canvas.clientTop : (innerHeight-height)/2;
  const blocked:Barrier[]=[];
  function reserve(x:number,z:number,r:number) {
    const [cx,cy]=project(x,z);
    blocked.push({left:cx-r,right:cx+r,top:cy-r,bottom:cy+r});
  }
  reserve(player.pos.x,player.pos.z,9);
  for (const gate of MAP_DESTINATIONS) reserve(gate.x,gate.z,big?13:9);
  labels=[];
  if (big) {
    for (const label of document.querySelectorAll<HTMLElement>('#map-travel .travel-pin:not([hidden])')) {
      const box=label.getBoundingClientRect();
      labels.push(box);
      blocked.push({left:box.left-left,right:box.right-left,top:box.top-top,bottom:box.bottom-top});
    }
  } else miniLeft=left;
  layer.hidden=false;
  layer.style.setProperty('--coin-size',radius*2+'px');
  const placed:Point[]=[], shown=new Set<Stock>();
  ctx.save();
  forEachTraveler((pos,stock,weaponType)=>{
    if (!visible(pos.x,pos.z)) return;
    const [x,y]=project(pos.x,pos.z);
    if (x<0 || y<0 || x>width || y>height) return;
    const pin=placeCoin(x,y,width,height,radius,blocked,placed);
    if (!pin) return;
    placed.push(pin);
    shown.add(stock);
    if (Math.hypot(x-pin.x,y-pin.y)>radius) {
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(pin.x,pin.y);
      ctx.lineWidth=2.8;ctx.strokeStyle='#130d07';ctx.stroke();
      ctx.lineWidth=1.2;ctx.strokeStyle='#f4bb53';ctx.stroke();
    }
    const coin=coins.get(stock) ?? makeCoin(stock,weaponType);
    const rare=state.maxTravelerGear.includes(stock.weapon.id) && !state.owned.includes(stock.weapon.id)
      || state.maxTravelerGear.includes(stock.armor.id) && !state.ownedArmor.includes(stock.armor.id);
    coin.classList.toggle('max-stock',rare);
    const cx=left+pin.x, cy=top+pin.y;
    coin.style.transform=`translate(${cx}px,${cy}px) translate(-50%,-50%)`;
    if (hovered===coin) positionTip(cx,cy);
  });
  ctx.restore();
  for (const [stock,coin] of coins) if (!shown.has(stock)) {
    if (hovered===coin) dismiss();
    coin.remove();
    coins.delete(stock);
  }
}
