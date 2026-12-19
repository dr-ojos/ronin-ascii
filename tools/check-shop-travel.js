// Con Vite en ejecución, usar el perfil temporal de capture.mjs.
// node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/check-shop-travel.js)"
(async () => {
  const { state, player, progress, enemies, cap } = window.__ronin;
  // Use the same modules as the running game, including Vite's reload timestamps.
  const live = name => import(performance.getEntriesByType('resource')
    .find(entry => new URL(entry.name).pathname === '/src/' + name + '.ts').name);
  const { companionStatuses } = await live('companions');
  const { updateShop } = await live('shop');
  const { updateTeleport, resetTeleport, teleportButton, canReturnFromShop } = await live('teleport');
  const dungeon = await live('dungeon');
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const key = (code, shiftKey = false, type = 'keydown', repeat = false) =>
    dispatchEvent(new KeyboardEvent(type, { code, shiftKey, repeat }));
  const release = code => key(code, false, 'keyup');
  function tap(code, shift = false) { key(code, shift); release(code); }

  document.querySelector('#go').click();
  Object.assign(state, { ownedCompanions: ['lobo', 'aguila', 'leon'], companion: 'lobo' });
  key('KeyW');
  tap('KeyR', true);
  release('KeyW');
  check(companionStatuses().length === 1 && companionStatuses()[0].id === 'lobo' && companionStatuses()[0].alive, 'Una ranura');
  progress.setLevel(50);
  state.companion2 = 'aguila';
  for (const dir of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    key('ShiftLeft', true);
    key(dir, true);
    tap('KeyR', true);
    check(state.companion === 'lobo' && state.companion2 === 'aguila', 'Selección al correr con ' + dir);
    check(companionStatuses().filter(c => c.alive).length === 2, 'Invocación al correr');
    release(dir);
    release('ShiftLeft');
  }
  key('ShiftRight', true);
  key('KeyW', true);
  await cap.step(5);
  check(player.moving > .25, 'Carrera en curso');
  tap('KeyR', true);
  release('KeyW');
  tap('KeyR', true);
  check(state.companion === 'lobo', 'Cambio al frenar');
  await cap.step(18);
  tap('KeyR', true);
  release('ShiftRight');
  check(state.companion === 'leon' && state.companion2 === 'aguila', 'Cambio en reposo');

  const results = [];
  for (const mode of ['3d', 'hybrid']) {
    state.viewMode = mode;
    updateTeleport(11);
    player.pos.set(41, 2.75, 37);
    player.jumpY = 2;
    player.face = 1.2;
    state.yaw = .4;
    tap('KeyB');
    key('KeyB', false, 'keydown', true);
    check(canReturnFromShop() && teleportButton.textContent.includes('Volver'), 'Ida con B');
    player.pos.set(0, .86, -24);
    updateShop(0);
    tap('KeyE');
    await cap.step(1);
    const button = document.querySelector('.shop-exits .mpin-btn');
    check(state.menu === 'shop' && button?.offsetWidth > 0, 'Botón en la tienda');
    check(button.getBoundingClientRect().right <= innerWidth, 'Botón fuera de pantalla');
    if (mode === '3d') {
      tap('Escape');
      check(!state.menu && canReturnFromShop(), 'Salir sin viajar');
      tap('KeyE');
      tap('KeyB');
    } else button.click();
    check(!state.menu && !canReturnFromShop(), 'Cierre de tienda');
    check(player.pos.toArray().join() === '41,0.75,37' && player.face === 1.2 && state.yaw === .4, 'Posición y orientación');
    tap('KeyB');
    check(!canReturnFromShop(), 'Recarga después del regreso');
    results.push(mode);
  }

  for (const kuro of [false, true]) {
    updateTeleport(11);
    if (kuro) dungeon.enterKuroCastle();
    else { dungeon.spawnOverworldPortal(false); dungeon.enterDungeon(); }
    const map = dungeon.dungeonMapData();
    for (const r of map.rects) {
      player.pos.set(map.ox + (r.x0 + r.x1) / 2, 0, map.oz + (r.z0 + r.z1) / 2);
      dungeon.updateDungeon(.21);
      if (enemies.length) break;
    }
    check(state.inDungeon && enemies.length, 'Sala con enemigos');
    const pos = player.pos.clone(), foe = enemies[0], before = JSON.stringify(dungeon.dungeonStatus());
    const hp = --foe.hp;
    tap('KeyB');
    await cap.step(2);
    check(!state.inDungeon && !enemies.includes(foe) && canReturnFromShop(), 'Pausa de sala');
    teleportButton.click();
    check(player.pos.equals(pos) && state.inDungeon && state.inKuroCastle === kuro, 'Regreso al interior');
    check(JSON.stringify(dungeon.dungeonStatus()) === before && enemies.includes(foe) && foe.hp === hp, 'Sala conservada');
    await cap.step(1);
    results.push(dungeon.dungeonStatus().name);
    updateTeleport(11);
    tap('KeyB');
    if (kuro) resetTeleport();
    else {
      player.pos.set(18, 0, -15.5);
      updateTeleport(11);
      check(canReturnFromShop(), 'Margen para volver tras el aviso');
      player.pos.set(60, 0, 60);
      updateTeleport(11);
    }
    check(!canReturnFromShop() && !foe.g.parent && !map.chests.length, 'Abandono de sala');
  }
  return results;
})()
