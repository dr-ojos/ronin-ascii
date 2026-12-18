import * as T from 'three';
import type { Avatar } from './types';
import { shopRoninPos, shopCameraPos } from './shop-stage';

// Fit the actual projected outlines between the two shop panels. The model only turns
// around its long axis, so both hands stay in their animated positions.
const eye = new T.Vector3(), vertex = new T.Vector3();
const bounds = new T.Box3();
const projection = new T.Matrix4();
let offset = false;

export function clearInspection(camera: T.PerspectiveCamera) {
  if (offset) { camera.clearViewOffset(); offset = false; }
}

export function frameDesign(camera: T.PerspectiveCamera, sam: Avatar, trading: boolean) {
  if (trading) {
    camera.updateMatrixWorld();
    bounds.makeEmpty();
    bounds.expandByPoint(vertex.copy(shopRoninPos).project(camera));
    bounds.expandByPoint(vertex.copy(shopRoninPos).setY(shopRoninPos.y + 1.94).project(camera));
  }
  for (const hand of [sam.katana, sam.offhand]) {
    const art = hand.children.find(o => o.userData.dawn);
    if (!art) continue;
    if (!trading) { art.rotation.z = 0; continue; }
    // Only a handle can turn in the palm. The claws are strapped to the wrist.
    if (sam.katana.userData.dawnFamily !== 'guantes') {
      hand.worldToLocal(eye.copy(shopCameraPos));
      art.rotation.z = Math.atan2(eye.y,eye.x) + .16;
    }
    art.updateMatrixWorld(true);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(art.matrixWorld);
    for (const child of art.children) {
      const geo = (child as T.Mesh).geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const { min, max } = geo.boundingBox!;
      for (let i=0;i<8;i++) {
        vertex.set(i&1 ? max.x : min.x, i&2 ? max.y : min.y, i&4 ? max.z : min.z);
        bounds.expandByPoint(vertex.applyMatrix4(projection));
      }
    }
  }
  if (!trading) return;
  const w = innerWidth, h = innerHeight, portrait = w <= 760 && w <= h;
  const side = portrait ? 0 : w <= 1160 ? .3*w : Math.min(.28*w,440);
  const top = h <= 500 && !portrait ? 44 : w <= 950 ? 84 : h <= 690 ? 54 : T.MathUtils.clamp(.09*h,66,86);
  const bottom = portrait ? Math.min(415,.44*h)+76 : h <= 500 ? 0 : 46;
  const width = 1 - 2*(side+10)/w, height = 1-(top+bottom+20)/h;
  const scale = T.MathUtils.clamp(Math.min(2*width/(bounds.max.x-bounds.min.x),2*height/(bounds.max.y-bounds.min.y)),.1,1);
  const fit = (min:number,max:number,mid:number,half:number) =>
    T.MathUtils.clamp(0,mid-half-min*scale,mid+half-max*scale);
  const dx = fit(bounds.min.x,bounds.max.x,0,width);
  const dy = fit(bounds.min.y,bounds.max.y,(bottom-top)/h,height);
  camera.zoom *= scale;
  camera.setViewOffset(w,h,-dx*w/2,dy*h/2,w,h);
  offset = true;
}
