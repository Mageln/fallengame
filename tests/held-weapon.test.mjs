import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => vite.close());
const { WEAPONS, UNARMED_WEAPON_ID } = await vite.ssrLoadModule('/src/game/constants.ts');
const { SHOP_WEAPONS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const heldWeaponModule = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
const {
  heldWeaponHandPath, heldWeaponPath, characterSpritePath, DEFAULT_HELD_WEAPON_POSE,
  resolveHeldWeaponPose, weaponPoseStyle, heldWeaponTransformStyle,
} = heldWeaponModule;
const { characterLayers } = await vite.ssrLoadModule('/src/game/characterParts.ts');
const { HeldWeapon } = await vite.ssrLoadModule('/src/components/HeldWeapon.tsx');
const { CanvasCharacterLayers } = await vite.ssrLoadModule('/src/components/FallenCanvas/CanvasCharacterLayers.tsx');
const { drawCharacter, getHeldWeaponPosition } = await vite.ssrLoadModule('/src/components/FallenCanvas/drawCharacter.ts');
const { gameReducer, hydrateState } = await vite.ssrLoadModule('/src/game/reducer.ts');
const { createInitialState } = await vite.ssrLoadModule('/src/game/initialState.ts');

test('all weapons have safe full-frame authored composites with no separate hand overlay', async () => {
  const all = [...WEAPONS, ...SHOP_WEAPONS.map(entry => entry.weapon)];
  const paths = new Set();
  for (const weapon of all) {
    const path = heldWeaponPath(weapon.id); assert.ok(path, weapon.id); paths.add(path);
    const png = await readFile(`public${path}`);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(png.readUInt32BE(16), 402); assert.equal(png.readUInt32BE(20), 600);
    assert.equal(heldWeaponHandPath(weapon.id), undefined);
  }
  const hand = await readFile('public/characters/parts/hand_right.png');
  assert.deepEqual([...hand.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(hand.readUInt32BE(16), 402); assert.equal(hand.readUInt32BE(20), 600);
  assert.equal(paths.size, all.length);
  assert.equal(heldWeaponPath('__proto__'), undefined); assert.equal(heldWeaponPath('../weapon'), undefined);
  assert.equal(heldWeaponHandPath('__proto__'), undefined); assert.equal(heldWeaponHandPath('../weapon'), undefined);
});

test('weapon poses support per-id offsets and rotation around the grip', () => {
  // TS2305 regression guard: the named export (and its default alias) must exist
  // for `import { heldWeaponTransformStyle } from '../game/heldWeapon'` call sites.
  assert.equal(typeof heldWeaponTransformStyle, 'function');
  assert.equal(heldWeaponModule.default, heldWeaponTransformStyle);
  const overrides = { shop_bat: { offsetX: 8, offsetY: -6, rotationDeg: 12 } };
  const pose = resolveHeldWeaponPose('shop_bat', overrides);
  assert.deepEqual(pose, {
    ...DEFAULT_HELD_WEAPON_POSE,
    offsetX: 8,
    offsetY: -6,
    rotationDeg: 12,
  });
  assert.deepEqual(weaponPoseStyle(pose), {
    transform: 'translate(1.99%, -1%) rotate(12deg)',
    transformOrigin: '66.6667% 54%',
  });
  assert.deepEqual(heldWeaponTransformStyle('shop_bat'), {
    transform: 'translate(0%, 0%) rotate(0deg)',
    transformOrigin: '66.6667% 54%',
  });
});

test('unarmed players switch between real weapons and reload without a fist item', () => {
  const crowbar = WEAPONS.find((weapon) => weapon.id === 'rusty_crowbar');
  let state = { ...createInitialState(), gold: 1000, storedWeapons: [crowbar] };
  assert.equal(state.weapon.id, UNARMED_WEAPON_ID);
  const starter = heldWeaponPath(state.weapon.id);
  assert.equal(starter, undefined);
  assert.equal(characterSpritePath(state.weapon.id), '/pers1.png');
  assert.ok(characterLayers(state.equipmentIds, !starter).some(layer => layer.part === 'hand_right'));
  assert.equal(renderToStaticMarkup(React.createElement(HeldWeapon, { weaponId: state.weapon.id, className: 'weapon' })), '');
  state = gameReducer(state, { type: 'BUY_SHOP_ITEM', category: 'weapon', itemId: 'shop_bat', currency: 'gold' });
  const spent = state.gold;
  state = gameReducer(state, { type: 'EQUIP_SHOP_WEAPON', weaponId: 'shop_bat' });
  assert.equal(heldWeaponPath(state.weapon.id), '/characters/weapons/shop_bat.png');
  assert.ok(!characterLayers(state.equipmentIds, !heldWeaponPath(state.weapon.id)).some(layer => layer.part === 'hand_right'));
  assert.equal(state.gold, spent);
  assert.ok(!state.storedWeapons.some((weapon) => weapon.id === UNARMED_WEAPON_ID));
  state = hydrateState(JSON.parse(JSON.stringify(state)));
  assert.equal(heldWeaponPath(state.weapon.id), '/characters/weapons/shop_bat.png');
  state = gameReducer(state, { type: 'EQUIP_SHOP_WEAPON', weaponId: 'rusty_crowbar' });
  assert.equal(heldWeaponPath(state.weapon.id), '/characters/weapons/rusty_crowbar.png');
  assert.ok(!characterLayers(state.equipmentIds, !heldWeaponPath(state.weapon.id)).some(layer => layer.part === 'hand_right'));
  const equippedCrowbar = renderToStaticMarkup(React.createElement(HeldWeapon, { weaponId: state.weapon.id, className: 'weapon' }));
  assert.match(equippedCrowbar, /characters\/weapons\/rusty_crowbar\.png/);
  assert.doesNotMatch(equippedCrowbar, /characters\/parts\/hand_right\.png/);
});

test('transparent-bound positioning preserves weapon beyond the character silhouette', () => {
  const visible = { x: 69, y: 21, w: 223, h: 579 };
  const result = getHeldWeaponPosition({ x: 69, y: 21, width: 223, height: 579 }, visible, 402, 600);
  assert.deepEqual(result, { x: 0, y: 0, width: 402, height: 600 });
  for (const [width, height] of [[320, 568], [390, 844], [1920, 1080]]) {
    const pos = { x: width * .3, y: height * .2, width: width * .4, height: height * .6 };
    const output = getHeldWeaponPosition(pos, visible, 402, 600);
    assert.ok(output.x < pos.x && output.x + output.width > pos.x + pos.width);
  }
});

test('Canvas keeps only the body while the authored weapon composite renders in DOM', () => {
  const draws = []; const ctx = { drawImage: (...args) => draws.push(args) };
  const character = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const weapon = { src: '/characters/weapons/shop_bat.png', complete: true, naturalWidth: 402, naturalHeight: 600 };
  drawCharacter(ctx, { x: 10, y: 20, width: 201, height: 300 }, character, '#fff');
  assert.equal(draws.length, 1);
  assert.equal(draws[0][0], character);

  const overlay = renderToStaticMarkup(React.createElement(CanvasCharacterLayers, {
    layerRootRef: { current: null }, frameRef: { current: null }, artworkRef: { current: null },
    partLayers: [], cuffImages: [], clothingImages: [], heldWeaponId: 'shop_bat', heldWeaponImage: weapon, capImage: null,
  }));
  assert.match(overlay, /data-character-layer="weapon"/);
  assert.doesNotMatch(overlay, /data-character-layer="weapon-hand"/);
  assert.match(overlay, /characters\/weapons\/shop_bat\.png/);
  assert.doesNotMatch(overlay, /characters\/parts\/hand_right\.png/);
  assert.match(overlay, /transform:translate\(0%, 0%\) rotate\(0deg\)/);
  assert.match(overlay, /transform-origin:66\.6667% 54%/);
  assert.equal(renderToStaticMarkup(React.createElement(HeldWeapon, { weaponId: 'invalid', className: 'weapon' })), '');
  const preview = renderToStaticMarkup(React.createElement(HeldWeapon, { weaponId: 'shop_bat', className: 'weapon' }));
  assert.doesNotMatch(preview, /transform:/);
  const composed = renderToStaticMarkup(React.createElement(HeldWeapon, {
    weaponId: 'shop_bat', className: 'weapon', applyGameplayPose: true,
  }));
  assert.match(composed, /characters\/weapons\/shop_bat.png/);
  assert.doesNotMatch(composed, /characters\/parts\/hand_right\.png/);
  assert.match(composed, /transform:translate\(0%, 0%\) rotate\(0deg\)/);
  assert.doesNotMatch(composed, /data-character-layer="weapon-hand"/);
  const unarmed = renderToStaticMarkup(React.createElement(CanvasCharacterLayers, {
    layerRootRef: { current: null }, frameRef: { current: null }, artworkRef: { current: null },
    partLayers: [], cuffImages: [], clothingImages: [], heldWeaponImage: null, capImage: null,
  }));
  assert.doesNotMatch(unarmed, /data-character-layer="weapon(?:-hand)?"/);
});


test('equipped weapons use the handless body plus the authored composite; retired knuckles are not allowlisted', async () => {
  assert.equal(heldWeaponPath('shop_knuckles'), undefined);
  assert.equal(heldWeaponHandPath('shop_knuckles'), undefined);
  assert.equal(characterSpritePath('shop_knuckles'), '/pers1.png');
  for (const weapon of [...WEAPONS, ...SHOP_WEAPONS.map(entry => entry.weapon)]) assert.equal(characterSpritePath(weapon.id), '/characters/survivor-no-right-hand.png');
  assert.equal(characterSpritePath('unknown'), '/pers1.png');
  const body = await readFile('public/characters/survivor-no-right-hand.png');
  assert.equal(body.readUInt32BE(16), 402); assert.equal(body.readUInt32BE(20), 600);
});

test('all four public weapons can be purchased and selected with their own artwork', () => {
  for (const [id, path] of [
    ['shop_awp', '/weapon/awp.webp'], ['shop_deagle', '/weapon/deagle.jpg'],
    ['shop_m4a4', '/weapon/m4a4.webp'], ['shop_branch', '/weapon/vetka.webp'],
  ]) {
    const item = SHOP_WEAPONS.find(entry => entry.weapon.id === id);
    assert.ok(item); assert.equal(item.image, path);
    let state = { ...createInitialState(), gold: 10000 };
    state = gameReducer(state, { type: 'BUY_SHOP_ITEM', category: 'weapon', itemId: id, currency: 'gold' });
    assert.equal(state.gold, 10000 - item.price.gold);
    state = gameReducer(state, { type: 'EQUIP_SHOP_WEAPON', weaponId: id });
    assert.equal(state.weapon.id, id); assert.equal(heldWeaponPath(id), `/characters/weapons/${id}.png`);
    assert.equal(hydrateState(JSON.parse(JSON.stringify(state))).weapon.id, id);
  }
});
