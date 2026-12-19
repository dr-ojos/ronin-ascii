// Run with tools/capture.mjs in a disposable profile, with the game paused between steps.
(async()=>{
  const {cap,player,state,enemies}=window.__ronin;
  const live=name=>import(performance.getEntriesByType('resource')
    .find(e=>new URL(e.name).pathname==='/src/'+name+'.ts')?.name??'/src/'+name+'.ts');
  const {updateEnemies}=await live('enemy-ai');
  const {clearEnemyAttack}=await live('enemy-moves');
  const {camps,reset}=await live('encounters');
  const {templeMasters}=await live('temple-grounds');
  const {sealed}=await live('temple-seal');
  const {templeArms,templeFights}=await live('temple-trials');
  const {tryTalkTemple}=await live('temples');
  const {closeMenu}=await live('menu');
  const {collide}=await live('physics');
  const {surfaceY,toWorld}=await live('structures');
  const {snapCamera}=await live('camera');
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  await cap.scene({view:'game',settle:3});
  state.eclipseOpen=true;
  const results=[];
  const shots=location.search.includes('pictures');
  if(location.search.includes('hybrid')){
    state.viewMode='hybrid';
    dispatchEvent(new Event('resize'));
  }
  for(const {temple:t,x,z} of templeMasters){
    const c=camps.find(c=>c.trial?.place===t), e=t.technique;
    const at=(d)=>{
      const [px,pz]=toWorld(t.x,t.z,t.facing,0,d);
      player.pos.set(px,surfaceY(px,pz),pz);
      state.yaw=t.facing;
      player.face=t.facing+Math.PI;
      snapCamera();
    };
    const members=()=>enemies.filter(o=>o.camp===c);
    const scan=async(n)=>{
      for(let i=0;i<15 && members().length!==n;i++) await cap.step(4,1/30);
      check(members().length===n,e+' expected '+n+' got '+members().length+' '+c.roster+' '+player.pos.toArray());
    };
    player.invuln=100;
    check(c?.roster.length===17 && sealed(t),e+' start '+c?.roster.length+' seal '+sealed(t)+' camps '+camps.length+' state '+state.playing);
    const probe={x:x+1,z:z+.1};
    collide(probe,.45,1e4);
    check(Math.hypot(probe.x-x,probe.z-z)>4.5,e+' air bypass');
    at(9.5);tryTalkTemple();
    check(!state.menu,e+' teacher bypass');
    at(25);
    await scan(7);
    await cap.step(4);
    if(shots && e==='viento')await cap.shot('custodios/horda');
    for(const size of [7,9]){
      check(!members().some(o=>o.kind===t.guardian),e+' early boss');
      for(const o of members().slice(1))o.hp=0;
      await cap.step(2,1/30);
      check(members().length===1 && sealed(t),e+' reserves');
      members()[0].hp=0;
      await cap.step(2,1/30);
      await scan(size===7?9:1);
    }
    const boss=members()[0];
    check(boss.kind===t.guardian && boss.g.getObjectByName('temple-'+templeArms[e].weapon),e+' model');
    check(sealed(t),e+' premature access');
    at(18);
    if(shots){
      boss.g.rotation.y=t.facing;
      boss.t=2;
      await cap.step(3);
      await cap.shot('custodios/'+e);
    }
    // Step the actual AI separately from the global counter on a phase break.
    // Reset spacing between patterns, then let every attack and follow-up resolve.
    const attacks=new Set();
    for(const phase of [1,2,3]){
      boss.hp=boss.maxHp*[0,1,.64,.32][phase];
      const cycle=templeFights[e][phase-1];
      for(let index=0;index<(phase===1?3:1);index++){
        clearEnemyAttack(boss);
        boss.state='chase';boss.t=0;
        const [bx,bz]=toWorld(t.x,t.z,t.facing,0,15);
        boss.g.position.set(bx,surfaceY(bx,bz),bz);
        at(18);
        updateEnemies(1/30);
        check(boss.phase===phase,e+' phase '+phase);
        check(boss.attack?.move===cycle[index],e+' pattern '+phase+' '+index+' '+boss.attack?.move.title);
        let warned=false;
        for(let tick=0;tick<120 && boss.attack;tick++){
          attacks.add(boss.attack.move.title);
          warned ||= boss.attack.warning.visible;
          updateEnemies(1/30);
        }
        check(warned && !boss.attack && boss.state==='recover',e+' unfinished strike');
      }
    }
    check(attacks.size===5,e+' missing attack '+[...attacks]);
    boss.hp=0;
    await cap.step(3,1/30);
    check(!sealed(t) && !c.roster.length && state.learnedTechniques.includes(e),e+' finish');
    at(9.5);
    tryTalkTemple();
    check(state.menu==='temple',e+' teacher locked');
    closeMenu();
    results.push({e,attacks:[...attacks]});
  }
  check(results.length===5,'missing temples');
  reset();
  check(templeMasters.every(({temple})=>sealed(temple)),'seal reset');
  check(camps.filter(c=>c.trial).every(c=>c.trial.wave===0 && c.roster.length===17),'wave reset');
  return results;
})()
