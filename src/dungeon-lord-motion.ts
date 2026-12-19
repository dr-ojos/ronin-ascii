// A continuous phase value for secondary motion. Keep the combat clock and
// all the hit / windup timings independent of the visual transformation.
export class LordMotion {
  phase = 1;
  time = 0;
  rage = 0;
  load = 0;
  stun = 0;
  flash = 0;
  release = 0;
  rise = 0;
  update(dt:number, phase:number, pose:string, progress:number, dazed:boolean) {
    if(phase>this.phase) this.flash=1;
    if(phase<this.phase) this.flash=this.rage=this.load=0;
    this.phase=phase;
    this.time+=dt;
    const speed=1-Math.exp(-dt*6);
    this.flash=Math.max(0,this.flash-dt*1.32);
    this.rage+=(phase-1-this.rage)*speed;
    const p=Math.min(1,Math.max(0,progress));
    const aim=pose==='windup'&&!dazed ? Math.sin(Math.min(1,p/.83)*Math.PI*.5)**2 : 0;
    this.load+=(aim-this.load)*(1-Math.exp(-dt*(aim>this.load?10:17)));
    this.stun+=(Number(dazed)-this.stun)*speed;
    this.release=pose==='strike'&&!dazed ? 1-p*p*(3-2*p) : 0;
    // Chest opens, rises, then settles into a lower guard.
    this.rise=dazed?0:Math.sin(this.flash*Math.PI)*(1-this.release);
  }
}
