// Run with tools/capture.mjs against the dev server, using a fresh profile.
(async () => {
  const { cap, player, state, scene } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/'+name+'.ts')?.name ?? '/src/'+name+'.ts');
  const { MARKETS, SOUTH, START_POINT } = await live('market-villages');
  const { marketRings, TRAILS } = await live('map');
  const { updateTeleport, canReturnFromShop } = await live('teleport');
  const { camps, discovered } = await live('encounters');
  const { collide } = await live('physics');
  const { surfaceY } = await live('structures');
  const { shopRoninPos } = await live('shop-stage');
  const check = (ok,msg) => { if (!ok) throw Error(msg); };
  document.querySelector('#go').click();
  await cap.step(8);
  cap.freeze(true);
  check(player.pos.distanceTo(START_POINT)<.1 && player.face===Math.PI && state.yaw===0,'Start position');
  check(discovered.has(SOUTH.id) && !discovered.has('claro'),'First discovery');
  check(!camps.some(c=>c.active && Math.hypot(c.x-SOUTH.x,c.z-SOUTH.z)<75),'Unsafe spawn');
  const results = [];
  for (const m of [SOUTH,MARKETS[0]]) {
    const at = (x,z) => player.pos.set(m.x+x,surfaceY(m.x+x,m.z+z),m.z+z);
    at(0,4);
    await cap.step(12);
    const locals = scene.getObjectsByProperty('name','villager').filter(v=>v.visible);
    check(locals.length>=6 && locals.every(v=>Math.abs(v.position.y-m.y)<.3),'Missing villagers '+m.id);
    const free = (x,z) => {
      const p={x,z}; collide(p,.45);
      check(Math.hypot(p.x-x,p.z-z)<.001,'Blocked at '+[x,z]);
    };
    for (const [x,z] of marketRings[MARKETS.indexOf(m)].pts) free(x,z);
    if (m===SOUTH) for (const [x,z] of TRAILS[6].pts.slice(-40)) free(x,z);
    for (let z=4;z>=-24;z-=.25) free(m.x,m.z+z);
    for (let x=0;x<=21;x+=.25) free(m.x+x,m.z-17.5);
    for (let z=-17.5;z>=-24;z-=.25) free(m.x+11.5,m.z+z);
    for (const [x,name,h] of [[0,'Masa',.88],[11.5,'Eira',.27]]) {
      at(x,-24);
      await cap.step(3);
      check(state.indoors && Math.abs(player.pos.y-m.y-h)<.04,'Indoor floor '+m.id+' '+name);
      check(scene.getObjectByName(name).position.distanceTo(player.pos)<2.2,'NPC '+name);
      await cap.press('KeyE');
      check(state.menu==='shop' && Math.abs(shopRoninPos.z-m.z+24.38)<.01,'Shop stage '+name);
      results.push([m.id,document.querySelector('#shop-title').textContent]);
      await cap.press('Escape');
    }
    at(-52,7);
    await cap.step(2);
    updateTeleport(11);
    const before=player.pos.clone();
    await cap.press('KeyB');
    check(canReturnFromShop() && player.pos.x===m.x && player.pos.z===m.z-15.5,'Nearest shop');
    await cap.press('KeyB');
    check(player.pos.distanceTo(before)<.01,'Return to field');
  }
  return results;
})()
