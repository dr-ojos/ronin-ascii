// Run in the isolated browser profile of tools/capture.mjs against the dev build.
// node tools/capture.mjs 'http://127.0.0.1:5173/?seed=7' "$(cat tools/check-sweep-elements.js)"
(async () => {
  const { cap, state, player, scene } = window.__ronin;
  const { chooseClass } = await import('/src/class-select.ts');
  const { CLASS_IDS } = await import('/src/classes.ts');
  const { attackForm, attackMove } = await import('/src/combat-moves.ts');
  const { weapon } = await import('/src/weapons.ts');
  const melee = await import('/src/melee-elements.ts');
  let checked = 0;
  for (const id of CLASS_IDS) {
    const playing = state.playing;
    state.playing = false;
    chooseClass(id);
    state.playing = playing;
    melee.previewStartingElement(melee.elements[0]);
    melee.commitStartingElement();
    for (const mode of ['3d', 'hybrid']) {
      await cap.scene({ mode, settle: 6, armor: state.armor });
      for (const element of melee.elements) {
        const label = [id, mode, element.id].join(' / ');
        if (melee.selectedElement !== element && !melee.changeElement(element, { menu: 'inventory' })) {
          throw Error('Could not equip ' + label);
        }
        await cap.press('KeyJ');
        const w = weapon();
        const move = attackMove(attackForm(w.id, w.form), 'sweep', 2, id);
        const contact = player.attackDur * move.strikes.at(-1).at;
        await cap.step(4, (contact + .155 - 1/60) / 4);
        const strokes = scene.children.filter(o => o.name === 'class-sweep-' + id);
        const rim = scene.getObjectByName('elemental-cut-' + element.id);
        const trail = scene.getObjectByName('jin-barrido-estela');
        if (!rim || !strokes.length || !strokes.every(({ material: { uniforms: u } }) =>
          u.hue.value.getHex() === element.glow && u.edge.value.getHex() === element.edge)
          || (id === 'jinwoo' && trail?.material.uniforms.glow.value.getHex() !== element.glow)) {
          throw Error('Wrong or missing elemental sweep for ' + label);
        }
        checked++;
        await cap.step(10, .14);
      }
    }
  }
  return { checked };
})()
