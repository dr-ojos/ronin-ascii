import { player, state } from './state';
import { destinations, gateOpen } from './village-gates';
import { forEachTraveler, travelerOffer } from './travelers';
import { travelerIcon } from './traveler-icons';
import { placeCoin, travelerMarker, type Barrier, type Point } from './traveler-pins';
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

const markers=new Map<Stock,HTMLElement>();
let hovered:HTMLElement | undefined;
let miniLeft=0, tipWidth=0, tipHeight=0;
const travelLabels:DOMRect[]=[];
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
  const big=state.bigMap;
  const top=Math.max(big ? 40 : 8,Math.min(innerHeight-tipHeight-(big ? 82 : 8),y-tipHeight/2));
  const left=x-tipWidth-17;
  const choices=big ? [x+17,left] : [miniLeft-tipWidth-12,left];
  const fits=(a:number)=>a>=8 && a+tipWidth<=innerWidth-8;
  const clear=(a:number)=>!travelLabels.some(b=>a+tipWidth>b.left && a<b.right && top+tipHeight>b.top && top<b.bottom);
  tip.style.left=(choices.find(a=>fits(a) && clear(a)) ?? choices.find(fits) ?? 8)+'px';
  tip.style.top=top+'px';
}

function makeMarker(stock:Stock, weaponType:string) {
  const node=document.createElement('span');
  node.setAttribute('role','img');
  const {traveler,weapon,armor}=stock;
  node.setAttribute('aria-label',traveler+' · '+weapon.name+' · '+armor.name);
  node.onmouseenter=()=>{
    hovered=node;
    const entry=(item:typeof weapon|typeof armor, type:string)=>{
      const {owned,label}=travelerOffer(item);
      const cost=owned ? 'En tu poder' : item.price.toLocaleString('es-CL')+' mon';
      const highlight=!owned && state.maxTravelerGear.includes(item.id);
      return `<div${highlight?' class="max-offer"':''}><img alt="" src="${travelerIcon(item)}"><span><b>${label}</b><small>${type} · ${cost}</small></span></div>`;
    };
    tip.innerHTML=`<strong>${traveler}</strong><small>Legendarias exclusivas</small>`+
      entry(weapon,weaponType)+
      entry(armor,'Armadura');
    tip.hidden=false;
    tipWidth=tip.offsetWidth;
    tipHeight=tip.offsetHeight;
    const rect=node.getBoundingClientRect();
    positionTip(rect.left+rect.width/2,rect.top+rect.height/2);
  };
  node.onmouseleave=()=>{ if (hovered===node) dismiss(); };
  layer.append(node);
  markers.set(stock,node);
  return node;
}

export function drawTravelerMap(ctx:CanvasRenderingContext2D, project:Project, width:number, height:number,
    big:boolean, visible:(x:number,z:number)=>boolean, labels:readonly Barrier[]=[]) {
  if (big!==state.bigMap || !state.playing || state.menu || state.dead || state.inDungeon || state.photo) return;
  const radius=big ? 11 : 8;
  const canvas=ctx.canvas, rect=big ? null : canvas.getBoundingClientRect();
  const left=rect ? rect.left+canvas.clientLeft : (innerWidth-width)/2;
  const top=rect ? rect.top+canvas.clientTop : (innerHeight-height)/2;
  const blocked:Barrier[]=[...labels];
  for (const pos of [player.pos, ...destinations.filter(gateOpen)]) {
    const [cx,cy]=project(pos.x,pos.z), r=big ? 13 : 9;
    blocked.push({left:cx-r,right:cx+r,top:cy-r,bottom:cy+r});
  }
  travelLabels.length=0;
  if (big) {
    // The travel controls sit above the canvas. Leave their full hit areas clear.
    for (const label of document.querySelectorAll<HTMLElement>('#map-travel .travel-pin:not([hidden])')) {
      const box=label.getBoundingClientRect();
      travelLabels.push(box);
      blocked.push({left:box.left-left,right:box.right-left,top:box.top-top,bottom:box.bottom-top});
    }
  } else miniLeft=left;
  layer.hidden=false;
  layer.style.setProperty('--coin-size',radius*2+'px');
  const placed:Point[]=[], shown=new Set<Stock>();
  ctx.save();
  forEachTraveler((pos,stock,weaponType)=>{
    if (!visible(pos.x,pos.z)) return;
    const marker=travelerMarker(stock,state,big);
    if (!marker) return;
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
    const node=markers.get(stock) ?? makeMarker(stock,weaponType);
    if (node.className!==marker) {
      if (hovered===node) dismiss();
      node.className=marker;
    }
    const cx=left+pin.x, cy=top+pin.y;
    node.style.transform=`translate(${cx}px,${cy}px) translate(-50%,-50%)`;
    if (hovered===node) positionTip(cx,cy);
  });
  ctx.restore();
  for (const [stock,node] of markers) if (!shown.has(stock)) {
    if (hovered===node) dismiss();
    node.remove();
    markers.delete(stock);
  }
}
