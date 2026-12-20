// node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/check-map-travel.js)"
(async () => {
  const { state, player, cap, scene } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/' + name + '.ts')?.name ?? '/src/' + name + '.ts');
  const { MAP_DESTINATIONS } = await live('map');
  const { collide } = await live('physics');
  const { surfaceY } = await live('structures');
  const { updateTeleport, canReturnFromShop } = await live('teleport');
  const { updateMinimap, zoomBigMap } = await live('minimap');
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const layer = document.querySelector('#map-travel');
  const pins = MAP_DESTINATIONS.map(d=>layer.querySelector('[aria-label="Viajar a '+d.name+'"]'));
  const open = async (key='KeyN') => {
    await cap.press(key);
    updateMinimap(.1);
    check(state.bigMap && !layer.hidden, 'Map did not open');
  };
  const start = MAP_DESTINATIONS.find(d=>d.id==='start');
  await cap.scene({at:[start.x,start.z+2],hud:true,settle:10});
  check(state.prompt.includes('Torii'), 'No travel hint at the starting arch');
  state.eclipseOpen = false;
  for (const {x,z,id} of MAP_DESTINATIONS) {
    const post = id==='sanctuary' ? 2.2 : 3.5;
    check(scene.getObjectByName('torii-'+id), 'Missing arch');
    for (const side of [-1,1]) {
      const p = {x:x+side*post,z};
      collide(p,.45);
      check(Math.abs(p.x-x)<post-.3, 'Missing post collider');
    }
    for (let d=-5;d<=9;d+=.25) {
      const p = {x,z:z+d}; collide(p,.45);
      check(p.x===x && p.z===z+d, 'Gate blocked');
    }
  }
  for (const i of [1,0,2,3]) {
    await open(i===1 ? 'KeyE' : 'KeyN');
    if (i===1) check(pins[3].disabled,'Already at the start gate');
    if (i!==1) check(pins.every(p=>p.disabled),'Cooldown ignored');
    updateTeleport(11);
    updateMinimap(.1);
    const [x,z] = MAP_DESTINATIONS[i].landing;
    check(!pins[i].disabled && !pins[i].hidden,'No destination');
    pins[i].click();
    check(!state.bigMap && layer.hidden && player.pos.x===x && player.pos.z===z,'Wrong landing');
    check(player.pos.y===surfaceY(x,z) && !state.eclipseOpen, 'Elevation or seal changed');
    await cap.step(4);
  }
  updateTeleport(11);
  player.pos.set(88,surfaceY(88,-215),-215);
  const before = player.pos.clone();
  await cap.press('KeyB');
  check(canReturnFromShop(), 'Shop visit');
  await open();
  layer.querySelector('.travel-return').click();
  check(player.pos.equals(before) && !state.bigMap && !canReturnFromShop(), 'Shop return');
  state.eclipseOpen = true;
  await open();
  updateTeleport(11); updateMinimap(.1);
  check(pins.every(p=>!p.hidden), 'World map missing a destination');
  zoomBigMap(4); updateMinimap(.1);
  check(pins[0].hidden && !pins[0].getClientRects().length,'Offscreen label after zoom');
  zoomBigMap(-4); updateMinimap(.1);
  check(!pins[0].hidden,'Missing zoomed-out label');
  const rect = document.querySelector('#bigmap').getBoundingClientRect();
  const { x, z, landing } = MAP_DESTINATIONS[0];
  const { DEPTH, TOP } = await live('frontier');
  layer.dispatchEvent(new MouseEvent('click',{clientX:rect.left+rect.width*(.5+x/DEPTH),clientY:rect.top+rect.height*(TOP+z)/DEPTH}));
  check(player.pos.z===landing[1] && !state.bigMap,'Map point click');
  return {gates:MAP_DESTINATIONS.length, destinations:pins.length, shopReturn:true, zoom:true, seal:true};
})()
