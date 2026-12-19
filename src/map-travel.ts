import { villageRaidStatus } from './encounters';
import { MAP_DESTINATIONS } from './map';
import { player, state } from './state';
import { canReturnFromShop, mapTravelBlock, nearTravelGate, tryMapTravel, tryShopTravel } from './teleport';
import './map-travel.css';

const layer = document.createElement('nav');
layer.id = 'map-travel';
layer.hidden = true;
layer.setAttribute('aria-label','Viaje rápido');
layer.innerHTML = `<div class="travel-instruction"><b>VIAJE RÁPIDO</b><span></span>
  <button type="button" class="travel-return" hidden>Volver al punto de partida</button>
  <button type="button" class="travel-aid" hidden></button></div>`;
const hint = layer.querySelector('span')!;
const back = layer.querySelector('button')!;
const aid = layer.querySelector<HTMLButtonElement>('.travel-aid')!;
aid.onclick = () => {
  const raid = villageRaidStatus();
  if (!raid || raid.fighting || raid.nearby) return;
  if (tryMapTravel({ name: raid.name, landing: [raid.x, raid.z] })) layer.hidden = true;
};
back.onclick = () => {
  if (state.bigMap && canReturnFromShop() && tryShopTravel()) {
    state.bigMap = false;
    layer.hidden = true;
  }
};

const icon = 'M1 2Q12 5 23 2L22 5Q12 7 2 5ZM4 6h16v2h-3v3h4v2h-4l1 9h-3l-.5-9h-5L9 22H6l1-9H3v-2h4V8H4zm5.5 2v3h1.5V8zm3.5 0v3h1.5V8z';
const torii = new Path2D(icon);
type Project = (x:number,z:number)=>[number,number];
export function drawNearbyGates(ctx: CanvasRenderingContext2D, project: Project) {
  for (const {x,z} of MAP_DESTINATIONS) {
    if (Math.hypot(player.pos.x-x,player.pos.z-z)>112) continue;
    ctx.save();
    ctx.translate(...project(x,z)); ctx.scale(.71,.71); ctx.translate(-12,-12);
    ctx.lineWidth=3.2; ctx.strokeStyle='#0c1016'; ctx.stroke(torii);
    ctx.fillStyle='#ffa365'; ctx.fill(torii);
    ctx.restore();
  }
}

const pins = MAP_DESTINATIONS.map(destination => {
  const button = document.createElement('button');
  button.className = 'travel-pin';
  button.type = 'button';
  button.setAttribute('aria-label','Viajar a ' + destination.name);
  button.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="${icon}"/>
  </svg>${destination.name}`;
  button.onclick = () => { if (tryMapTravel(destination)) layer.hidden = true; };
  layer.append(button);
  return { destination, button, x:0, y:0 };
});
document.body.append(layer);

// The focusable labels sit beside their map positions, leaving the player's
// arrow and nearby walls unobstructed. The point itself is also clickable.
function pinAt(e: MouseEvent) {
  return pins.find(p => !p.button.hidden && Math.hypot(p.x-e.clientX,p.y-e.clientY)<13);
}
layer.onmousemove = e => {
  layer.style.cursor = pinAt(e)?.button.disabled === false ? 'pointer' : '';
};
layer.onclick = e => { if (e.target === layer) pinAt(e)?.button.click(); };

export function hideTravelMap() { layer.hidden = true; }

export function drawTravelMap(ctx: CanvasRenderingContext2D, side: number, project: Project) {
  layer.hidden = !state.playing || state.dead || state.inDungeon;
  if (layer.hidden) return;
  const reason = mapTravelBlock(), currentGate = nearTravelGate();
  back.hidden = !canReturnFromShop();
  const raid = villageRaidStatus();
  aid.hidden = !raid || raid.fighting;
  if (raid && !aid.hidden) {
    const action = raid.nearby ? 'Defiende la plaza' : 'Ir en ayuda';
    const time = raid.warning ? `Ataque en ${raid.warning} s` : `Bajo ataque · ${raid.response} s`;
    const label = `⚔ ${action} · ${raid.name} · ${time}`;
    if (aid.textContent !== label) aid.textContent = label;
    aid.disabled = !!reason || raid.nearby;
  }
  const left = (innerWidth-side)/2, top = (innerHeight-side)/2;
  let previous = 0, shown = 0;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const pin of pins) {
    const { destination, button } = pin;
    const [x,y] = project(destination.x,destination.z);
    button.hidden = x<0 || y<0 || x>side || y>side;
    if (button.hidden) continue;
    shown++;
    pin.x = left+x; pin.y = top+y;
    // The western side of the starting pin belongs to the Tide Temple.
    const right = pin.x < 206 || (destination.id==='start' && pin.x+206<innerWidth);
    const labelX = x+(right ? 1 : -1)*32;
    const labelY = Math.max(previous+36, Math.min(y,side-24));
    previous = labelY;
    button.classList.toggle('right',right);
    // At world scale the torii covers the beacon. Flag its clickable label too.
    const threatened = raid && raid.x === destination.landing[0] && raid.z === destination.landing[1];
    button.classList.toggle('threatened', !!threatened);
    const name = threatened ? raid.name : destination.name;
    if (button.lastChild!.textContent !== name) {
      button.lastChild!.textContent = name;
      button.setAttribute('aria-label', 'Viajar a ' + name);
    }
    button.style.left = (left+labelX)+'px';
    button.style.top = (top+labelY)+'px';
    const here = currentGate===destination || Math.hypot(player.pos.x-destination.landing[0],player.pos.z-destination.landing[1])<3;
    button.disabled = !!reason || here;
    const color = here ? '#8cf0bc' : '#ffdb91';
    ctx.beginPath(); ctx.moveTo(labelX,labelY); ctx.lineTo(x,y);
    ctx.strokeStyle='#0b0e13'; ctx.lineWidth=3.6; ctx.stroke();
    ctx.strokeStyle=color; ctx.lineWidth=1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y,here ? 9 : 5,0,Math.PI*2);
    if (!here) { ctx.fillStyle='#12141b'; ctx.fill(); }
    ctx.stroke();
  }
  ctx.restore();
  const text = reason || (!aid.hidden ? '' : shown ? 'Elige un torii en el mapa' : 'Aleja el mapa para ver los torii');
  if (hint.textContent !== text) hint.textContent = text;
}
