import * as T from 'three';

// Painted in plate coordinates. The relief, silver edges and polished channels
// share the same design, so highlights move across the carving as he turns.
let atlas: ReturnType<typeof engravings> | undefined;
function engravings() {
  const sheet = (fill: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = fill; ctx.fillRect(0, 0, 512, 512);
    return ctx;
  };
  const blue = sheet('#7d8cac'), height = sheet('#808080'), rough = sheet('#bfbfbf');
  const wash = blue.createLinearGradient(0, 0, 512, 410);
  ['#3c5489', '#98b7e2', '#576697', '#aec5ff', '#4a5993'].forEach((c,i) => wash.addColorStop(i / 4,c));
  blue.fillStyle = wash; blue.fillRect(0,0,512,512);
  const paths = [
    'M256 470 Q238 368 155 350 Q53 327 17 215 Q69 275 131 265 Q221 259 256 381',
    'M256 292 C200 147 86 254 39 99 Q106 167 185 113 Q144 143 174 166 Q235 203 256 292',
    'M256 244 Q241 159 192 115 Q231 128 256 44',
    'M80 304 Q111 313 174 300 Q219 302 242 375',
    'M14 302 Q84 399 174 385 L228 434 Q100 423 14 302',
    'M256 489 Q89 492 11 408 M256 505 Q109 509 5 436',
  ].map(d => new Path2D(d));
  for (const ctx of [blue, height, rough]) {
    const shades = ctx === blue ? ['#233364','#c6e1ff','#728fd7'] :
      ctx === height ? ['#383838','#e0e0e0','#959595'] : ['#ffffff','#606060','#989898'];
    for (let side=0;side<2;side++) {
      for(const path of paths) for (const [i,w] of [12,7,3].entries()) {
        ctx.lineWidth=w;ctx.strokeStyle=shades[i];ctx.stroke(path);
      }
      ctx.translate(512,0);ctx.scale(-1,1);
    }
    for(let i=0;i<1600;i++){
      const x=(i*109+i*i*17)%512, y=(i*83+Math.floor(i/11)*7)%512;
      ctx.strokeStyle=i%2?'#fff3':'#07162a33';
      ctx.lineWidth=i%5?.55:1;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+i%29,y-2-i%4);ctx.stroke();
    }
  }
  function tex(ctx: CanvasRenderingContext2D) {
    const map = new T.CanvasTexture(ctx.canvas);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy=8;
    return map;
  }
  const map=tex(blue);map.colorSpace=T.SRGBColorSpace;
  return { map, bumpMap:tex(height), roughnessMap:tex(rough) };
}

export function blueSteel(color:number, edge:boolean) {
  const steel = new T.MeshPhysicalMaterial({
    ...(atlas ??= engravings()), color, side:T.DoubleSide,
    bumpScale:edge?.0014:.0026, metalness:edge?.71:.52, roughness:edge?.43:.61,
    clearcoat:.38, clearcoatRoughness:.24, emissive:edge?0x0b2455:0x040d28, emissiveIntensity:.6
  });
  return steel;
}
