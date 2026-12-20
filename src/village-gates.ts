// The four permanent destinations stay available from the start. Village
// arches share one position and unlock rule across the world and both maps.
import { inNorth } from './frontier';
import { MAP_DESTINATIONS, lostVillages, northernVillages, place, roadVillages } from './map';
import { REFUGE } from './market-villages';
import { state } from './state';

export type Destination = {
  id: string; name: string; x: number; z: number;
  landing: readonly [number, number];
  village?: boolean; yaw?: number;
};

function gate(id: string, name: string, offset: number, yaw = 0): Destination {
  const p = place(id);
  const x = p.x + offset*Math.sin(yaw), z = p.z + offset*Math.cos(yaw);
  // Leave the well, the market stalls and the raid landing free.
  return { id, name, x, z, village: true, yaw,
    landing: [x + 2.4*Math.sin(yaw), z + 2.4*Math.cos(yaw)] };
}

export const villageGates = [
  gate('aldea', 'Kiri', -5.8), gate('pueblo', 'Asagiri', -5.8),
  ...roadVillages.map(({id,name}) => gate(id, name.replace(/^ALDEA (DE |DEL )/, '')
    .toLowerCase().replace(/(^| )\p{L}/gu, c => c.toUpperCase()), -5.8)),
  ...lostVillages.filter(v => v.id === 'umbria' || v.id === 'bruma')
    .map(v => gate(v.id, v.id === 'umbria' ? 'Villa Umbría' : 'La Bruma', 0, v.yaw)),
  gate(REFUGE.id, 'Refugio de Sama', 0),
  ...northernVillages.map(v => gate(v.id, v.title, -9.4, v.yaw))
];
export const destinations: readonly Destination[] = [...MAP_DESTINATIONS, ...villageGates];

export function gateOpen(d: Destination) {
  if (!d.village) return true;
  if (inNorth(d.x,d.z) && !state.eclipseOpen) return false;
  return d.id === REFUGE.id ? state.refugeFound : state.villageGates.includes(d.id);
}

export function discoverGate(id: string) {
  const gate = villageGates.find(d => d.id === id);
  if (!gate || gateOpen(gate) || (inNorth(gate.x,gate.z) && !state.eclipseOpen)) return false;
  if (id === REFUGE.id) state.refugeFound = true;
  else state.villageGates.push(id);
  return true;
}
