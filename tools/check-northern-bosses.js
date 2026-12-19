// Run with tools/capture.mjs in its temporary profile. Exercise the real
// camp scan, then force health thresholds without touching a player's vault.
(async()=>{
  const {cap,player,state,enemies}=window.__ronin;
  const live=name=>import(performance.getEntriesByType('resource')
    .find(e=>new URL(e.name).pathname==='/src/'+name+'.ts')?.name??'/src/'+name+'.ts');
  const {northernSites,northernWaves}=await live('northern-bosses');
  const {surfaceY}=await live('structures');
  const {snapCamera}=await live('camera');
  const {counterName}=await live('phase-counter');
  const {camps}=await live('encounters');
  const {KINDS}=await live('enemies');
  const {moveDef}=await live('enemy-moves');
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const results=[];
  await cap.scene({view:'game',settle:3});
  state.eclipseOpen=true;
  for(const {kind,x,z} of northernSites){
    const camp=camps.find(c=>c.boss===kind);
    const def=KINDS[kind];
    const moves=new Set([...def.moves,...def.boss.enraged,...def.boss.phase3]);
    check(moves.size===5 && [...moves].every(id=>moveDef(id)?.title),kind+' rotation');
    check(camp?.chest?.state==='sealed',kind+' chest');
    player.pos.set(x,surfaceY(x,z+7),z+7);
    snapCamera();
    player.invuln=90;
    // Victory slows simulation time. Wait for the next encounter scan.
    for(let i=0;i<12&&!camp.active;i++)await cap.step(10,1/30);
    await cap.step(32);
    const members=()=>enemies.filter(e=>e.camp===camp);
    const leader=()=>members().find(e=>e.kind===kind);
    let en=leader();
    check(en && en.phase===1 && en.eventPower?.role==='northern',kind+' spawn');
    const near=camps.filter(o=>o!==camp && !o.route && Math.hypot(o.x-x,o.z-z)<52).map(o=>o.kinds[0]);
    check(near.length===0,kind+' occupied arena');
    check(!en.affixes.some(a=>a==='invocador'||a==='errante'||a==='regenerador'),kind+' affix');
    const hp=en.maxHp, counters=[], totals=[], chain=[];
    const verifyWave=phase=>{
      const expected=[kind,...northernWaves[kind].slice(0,phase).flat()].sort().join();
      check(camp.northernWave===phase && camp.roster.slice().sort().join()===expected
        && members().map(e=>e.kind).sort().join()===expected,kind+' wave '+phase+' '+camp.roster);
    };
    const tick=async()=>{
      await cap.step(5,1/30);
      const busy=members().filter(e=>e!==en && (e.state==='windup'||e.state==='charge'));
      check(busy.length<=(camp.northernWave===3?3:2) && busy.filter(e=>KINDS[e.kind].ranged).length<=1,kind+' crowd');
    };
    for(const phase of [1,2,3]){
      // Even a lethal blow must lead into the next phase.
      en.hp=phase===1?hp*.98:-hp;
      await cap.step(2,1/30);
      check(en.phase===phase && Math.abs(en.hp/en.maxHp-[0,.98,.66,.33][phase])<.001,kind+' phase '+phase+' '+en.hp);
      verifyWave(phase);
      totals.push(camp.roster.length-1);
      const beats=[];
      for(let frame=0;frame<300;frame+=5){
        const move=en.attack?.move;
        if(move?.title===counterName(kind,phase) && move!==beats.at(-1))beats.push(move);
        if(beats.length===phase+1 && !move)break;
        await tick();
      }
      check(beats.length===phase+1,kind+' counter '+phase+' '+beats.length+' '+en.state+' '+en.attack?.move.title);
      counters.push(beats.length);
    }
    // Let the boss choose and execute its phase III signature on its own.
    const first=moveDef(def.boss.phase3[0]);
    for(let frame=0;frame<420;frame+=5){
      const move=en.attack?.move;
      if(move && move!==chain.at(-1) && (chain.length || move===first)){
        chain.push(move);
        if(chain.length===1){
          const at=en.g.position;
          state.yaw=Math.atan2(player.pos.x-at.x,player.pos.z-at.z);
          snapCamera();
          await cap.step(12,1/30);
          await cap.shot('norte/'+kind+'-horda');
          state.viewMode='hybrid';
          dispatchEvent(new Event('resize'));
          await cap.step(2);
          await cap.shot('norte/'+kind+'-horda-mixto');
          state.viewMode='3d';
          dispatchEvent(new Event('resize'));
          state.yaw=0;
        }
      }
      if(chain.length>=3 && !move)break;
      await tick();
    }
    check(chain.length===3 && first.next===chain[1] && chain[1].next===chain[2],kind+' chain '+chain.map(m=>m.shape));
    if(kind==='veyrak'){
      player.pos.set(x,surfaceY(x,z+165),z+165);
      for(let i=0;i<15&&camp.active;i++)await cap.step(10,1/30);
      check(!camp.active,kind+' retreat');
      player.pos.set(x,surfaceY(x,z+7),z+7);
      snapCamera();
      for(let i=0;i<12&&!camp.active;i++)await cap.step(10,1/30);
      en=leader();
      check(en?.phase===1,kind+' reset');
      await cap.step(12,1/30);
      for(const phase of [2,3]){
        en.hp=-en.maxHp;
        await cap.step(3,1/30);
        check(en.phase===phase,kind+' re-entry');
        verifyWave(3);
      }
    }
    en.hp=0;
    await cap.step(5);
    check(camp.roster.length===12 && camp.chest.state==='sealed',kind+' early reward');
    for(const e of members())e.hp=0;
    await cap.step(5);
    check(!camp.roster.length && camp.chest.state==='closed',kind+' reward '+JSON.stringify([camp.roster,camp.chest.state]));
    results.push({kind,hp,totals,counters,chain:chain.map(m=>m.shape),chest:camp.chest.state});
  }
  return results;
})()
