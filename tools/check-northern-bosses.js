// Run with tools/capture.mjs in its temporary profile. Exercise the real
// camp scan, then force health thresholds without touching a player's vault.
(async()=>{
  const {cap,player,state,enemies}=window.__ronin;
  const live=name=>import(performance.getEntriesByType('resource')
    .find(e=>new URL(e.name).pathname==='/src/'+name+'.ts')?.name??'/src/'+name+'.ts');
  const {northernSites}=await live('northern-bosses');
  const {surfaceY}=await live('structures');
  const {snapCamera}=await live('camera');
  const {counterStrike}=await live('enemy-ai');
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
    check(moves.size===4 && [...moves].every(id=>moveDef(id)?.title),kind+' rotation');
    check(camp?.chest?.state==='sealed',kind+' chest');
    player.pos.set(x,surfaceY(x,z+7),z+7);
    snapCamera();
    player.invuln=90;
    // Victory slows simulation time. Wait for the next encounter scan.
    for(let i=0;i<12&&!camp.active;i++)await cap.step(10,1/30);
    await cap.step(32);
    const en=enemies.find(e=>e.camp===camp && e.kind===kind);
    check(en && en.phase===1,kind+' spawn '+JSON.stringify([camp.active,state.eclipseOpen,state.menu,player.pos.toArray(),en?.phase,enemies.map(e=>e.kind)]));
    const near=camps.filter(o=>o!==camp && !o.route && Math.hypot(o.x-x,o.z-z)<52).map(o=>o.kinds[0]);
    check(near.length===0,kind+' occupied arena');
    check(!en.affixes.some(a=>a==='invocador'||a==='errante'),kind+' solo');
    const hp=en.maxHp;
    en.state='chase';
    for(const phase of [2,3]){
      en.hp=hp*(phase===2?.59:.28);
      await cap.step(3);
      check(en.phase===phase,kind+' phase '+phase);
    }
    await cap.step(34,1/30);
    en.dazedT=0;
    const id={veyrak:'skyBreak',neruma:'deepSink',sarghel:'redClock'}[kind];
    counterStrike(en,id);
    const chain=[];
    await cap.step(17);
    for(let frame=0;frame<400;frame+=5){
      const move=en.attack?.move;
      if(move && move!==chain.at(-1)){
        chain.push(move);
        if(chain.length===1)await cap.shot('norte/'+kind+'-combate');
      }
      if(chain.length>=3 && !move)break;
      await cap.step(5,1/30);
    }
    check(chain.length>=3 && chain[0].next===chain[1] && chain[1].next===chain[2],kind+' chain '+chain.map(m=>m.shape));
    en.hp=0;
    await cap.step(5);
    check(!camp.roster.length && camp.chest.state==='closed',kind+' reward '+JSON.stringify([camp.roster,camp.chest.state]));
    results.push({kind,near,hp,phase:en.phase,chain:chain.map(m=>m.shape),chest:camp.chest.state});
  }
  return results;
})()
