import * as THREE from 'three';

const tau = 2 * Math.PI;
const { sin, cos } = Math;

// Pack related strokes into a single indexed mesh. Each has a curved spine, two
// tapered edges and its own colour/opacity profile. All the shapes are reusable.
type Vertex = [x: number, y: number, z: number, color: number, alpha: number];
class Strokes {
  private xyz: number[] = [];
  private rgba: number[] = [];
  private indices: number[] = [];
  strip(steps: number, point: (t: number, side: number) => Vertex) {
    const color = new THREE.Color();
    for (let i = 0; i <= steps; i++) {
      for (let side = -1; side <= 1; side++) {
        const [x,y,z,tint,alpha] = point(i/steps, side);
        const j = this.xyz.length / 3;
        this.xyz.push(x,y,z);
        color.setHex(tint);
        this.rgba.push(color.r, color.g, color.b, alpha);
        if (i < steps && side < 1) this.indices.push(j,j+1,j+3, j+1,j+4,j+3);
      }
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgba,4));
    g.setIndex(this.indices);
    return g;
  }
}

// Whorls rise on different pitches. Break the broad strands into fine trailing fibres.
export function cyclone() {
  const g = new Strokes();
  for (let i = 0; i < 14; i++) {
    const main = i < 4;
    g.strip(86, (t,s) => {
      const h = main ? t : (i%5)*.135 + t*.46;
      const a = i*2.4 + h*(main ? 12 : 16) + .16*sin(h*13+i);
      const w = sin(Math.PI*t);
      const r = .46 + 2.35*h*h + .22*sin(h*8+i) + (main ? 0 : .19) + s*.09*w;
      const y = h*5.85 + s*w*(main ? .32 : .07) + .14*sin(a*2);
      return [cos(a)*r + .57*h*h, y, sin(a)*r, s === -1 ? 0x0c789b : s ? 0x52ffd2 : 0xd6fff6,
        (s ? (main ? .09 : 0) : .94)*w];
    });
  }
  return g.build();
}

// Paired wing-like strokes in the local XZ plane. The z extent is the distance travelled.
export function cutWake(draw: boolean) {
  const g = new Strokes();
  for (let i = 0; i < 5; i++) {
    const sign = i%2 ? -1 : 1;
    g.strip(44, (t,s) => {
      const w = sin(Math.PI*t), a = (draw ? 5.4 : 2.1)*t + i*.35;
      const r = w * (i < 2 ? .54 : .52 + .16*i);
      const x = sign*r*(draw ? cos(a) : 1);
      const y = sign*r*sin(a) + (t-.5)*(draw ? .36 : 1.15);
      const size = s*w*(i < 2 ? .32 : .08);
      return [x+size*.65,y+size,t-.5,s ? (draw ? 0xff7022 : 0x2151f5) : (draw ? 0xffe692 : 0xacf7ff),
        (s ? .035 : i < 2 ? .98 : .86)*w];
    });
  }
  return g.build();
}

// A concave, veined corolla. Both faces are visible as the blossom opens.
export function corolla(count: number, base: number, middle: number, edge: number) {
  const g = new Strokes();
  for (let i = 0; i < count*2; i++) {
    const inner = i >= count;
    const a = tau*(i + (inner ? .5 : 0))/count;
    g.strip(24, (t,s) => {
      const curve = sin(Math.PI*t), width = s * curve * Math.PI*.87/count;
      const r = (.14+.86*t) * (inner ? .72 : 1);
      const h = t*t*(inner ? .55 : .25) + Math.abs(s)*curve*.095;
      return [cos(a)*r - sin(a)*width, h, sin(a)*r + cos(a)*width,
        t > .86 ? edge : s ? middle : base, (s ? .69 : .32) * Math.min(1,t*4)];
    });
  }
  return g.build();
}

export function quills() {
  const g = new Strokes();
  for (let i = 0; i < 3; i++) {
    const a = i*tau/3;
    g.strip(9,(t,s) => {
      const r = (.03+.13*sin(Math.PI*t))*(s+1)*.5;
      return [cos(a)*r,sin(a)*r,-.23-.41*t-.09*s, s === 1 ? 0xffeded : 0xfe3778,1];
    });
    g.strip(12,(t,s) => {
      const r = (.025 + .22*t)*s, roll = a+1.9*t;
      return [cos(roll)*r,sin(roll)*r,-.4-3.1*t, s === 0 ? 0xffc6ee : 0xee2571,(1-t)*(s ? .07 : .8)];
    });
  }
  return g.build();
}

// Fragmented strata, with a molten seam under a broken stone cap.
export function faultRocks() {
  const g = new Strokes();
  for (let i = 0; i < 4; i++) {
    const direction = i*tau/3;
    const size = i === 3 ? 1 : .48 + i*.1;
    const offset = i === 3 ? 0 : .35;
    for (let f = 0; f < 6; f++) {
      const stone = [0x3f3142,0x92634e,0x593d40,0x372c38,0x674843,0x965b37][f];
      g.strip(14,(t,s) => {
        const j = f + (s+1)*.5, a = j*tau/6;
        const radius = size * (.51-.29*t) * (1+.14*sin(a*3+i)) * Math.min(1,(1-t)*5);
        const lean = offset + .31*t;
        const h = t + .035*sin(a*2+i) * sin(t*Math.PI);
        return [cos(a)*radius + cos(direction)*lean, -1 + h*size*2.15, sin(a)*radius + sin(direction)*lean,
          t === .5 ? 0xff9d30 : t > .86 ? 0xc49e7a : stone,1];
      });
    }
  }
  return g.build();
}

// Fading, curved streamers attached to the orbiting object, with the tangent along +Z.
export function orbitWake(radius: number, span: number, color: number, accent: number) {
  const g = new Strokes();
  for (const i of [-1,0,1]) g.strip(28,(t,s) => {
    const a = span*t;
    return [radius*(1-cos(a)), (i*.17 + s*(i ? .036 : .19))*(1-t*.73), -radius*sin(a),
      s ? color : accent, (s ? 0 : i ? .75 : .45)*(1-t)];
  });
  return g.build();
}
