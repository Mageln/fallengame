import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { access, readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => vite.close());
const { SHOP_WEAPONS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const { WEAPONS } = await vite.ssrLoadModule('/src/game/constants.ts');
const { weaponImage } = await vite.ssrLoadModule('/src/game/weaponImages.ts');
const { heldWeaponHandPath, heldWeaponPreviewPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
const { WeaponImage } = await vite.ssrLoadModule('/src/components/WeaponImage.tsx');
const { StoreModal } = await vite.ssrLoadModule('/src/panels/Store.tsx');
const { GameContext } = await vite.ssrLoadModule('/src/game/GameContext.tsx');
const { createInitialState } = await vite.ssrLoadModule('/src/game/initialState.ts');

test('every shop and existing weapon has an available allowlisted image', async () => {
  for (const weapon of [...SHOP_WEAPONS.map(item => item.weapon), ...WEAPONS]) {
    const path = weaponImage(weapon.id);
    assert.ok(path, weapon.id); await access(`public${path}`);
  }
  for (const item of SHOP_WEAPONS) assert.equal(item.image, weaponImage(item.weapon.id));
  assert.equal(weaponImage('shop_knuckles'), undefined);
  assert.equal(weaponImage('__proto__'), undefined);
  assert.equal(weaponImage('../../something'), undefined);
});

test('retired knuckles art is absent from public assets, build output, and generator inputs', async () => {
  const removedFiles = [
    'public/characters/weapons/hand/shop_knuckles.png',
    'public/characters/weapons/shop_knuckles.png',
    'public/icon/shop/shop_knuckles.svg',
    'public/weapon/shop_knuckles.jpg',
    'tools/weapon-layers/_source/shop_knuckles.png',
    'tools/weapon-layers/hands/shop_knuckles.png',
    'tools/weapon-layers/shop_knuckles.png',
    'build/characters/weapons/hand/shop_knuckles.png',
    'build/characters/weapons/shop_knuckles.png',
    'build/icon/shop/shop_knuckles.svg',
    'build/weapon/shop_knuckles.jpg',
  ];
  for (const path of removedFiles) {
    await assert.rejects(access(path), { code: 'ENOENT' }, `${path} should be removed`);
  }
});

test('gameplay sprites contain only the prop; all weapons share one separate hand', async () => {
  const ids = new Set([...SHOP_WEAPONS.map(item => item.weapon.id), ...WEAPONS.map(weapon => weapon.id)]);
  assert.equal(ids.size, 24);
  assert.ok(!ids.has('shop_knuckles'));
  for (const id of ids) {
    const sourceComposite = await readFile(`tools/weapon-layers/_source/${id}.png`);
    const propLayer = await readFile(`tools/weapon-layers/${id}.png`);
    const gameSprite = await readFile(`public/characters/weapons/${id}.png`);
    assert.deepEqual(gameSprite, propLayer, `${id} must publish the hand-free prop layer`);
    assert.notDeepEqual(gameSprite, sourceComposite, `${id} must not keep the source hand`);
    assert.equal(gameSprite.subarray(1, 4).toString(), 'PNG', `${id} prop art`);
    assert.equal(gameSprite.readUInt32BE(16), 402, `${id} width`);
    assert.equal(gameSprite.readUInt32BE(20), 600, `${id} height`);
    assert.equal(heldWeaponHandPath(id), '/characters/parts/hand_right.png', `${id} uses the shared hand`);
  }
});

test('every weapon keeps a full-frame gameplay sprite and a tight held-weapon preview', async () => {
  const weapons = [...SHOP_WEAPONS.map(item => item.weapon), ...WEAPONS];
  for (const weapon of weapons) {
    const gameSprite = await readFile(`public/characters/weapons/${weapon.id}.png`);
    assert.equal(gameSprite.subarray(1, 4).toString(), 'PNG', `${weapon.id} gameplay sprite`);
    assert.equal(gameSprite.readUInt32BE(16), 402, `${weapon.id} gameplay width`);
    assert.equal(gameSprite.readUInt32BE(20), 600, `${weapon.id} gameplay height`);

    const previewPath = heldWeaponPreviewPath(weapon.id);
    assert.ok(previewPath, `${weapon.id} preview path`);
    const preview = await readFile(`public${previewPath}`);
    assert.equal(preview.subarray(1, 4).toString(), 'PNG', `${weapon.id} preview`);
    const width = preview.readUInt32BE(16);
    const height = preview.readUInt32BE(20);
    assert.ok(width > 0 && width < 402, `${weapon.id} preview width ${width}`);
    assert.ok(height > 0 && height < 600, `${weapon.id} preview height ${height}`);
  }
});

test('weapon component displays its picture and keeps a fallback for unknown saved weapons', () => {
  const weapon = SHOP_WEAPONS.find(item => item.weapon.id === 'shop_bat').weapon;
  const html = renderToStaticMarkup(React.createElement(WeaponImage, { weapon }));
  assert.match(html, /\/weapon\/shop_bat.jpg/); assert.match(html, /Обычная бита/);
  const fallback = renderToStaticMarkup(React.createElement(WeaponImage, { weapon: { id: 'old_unknown', name: 'Неизвестное оружие', icon: '⚔' } }));
  assert.match(fallback, /Неизвестное оружие/); assert.match(fallback, /⚔/);
});

test('shop displays hand-free weapon previews and legacy items without changing game state', async () => {
  const state = createInitialState();
  state.storedWeapons = [WEAPONS.find(w => w.id === 'rusty_crowbar')];
  const before = JSON.stringify(state);
  const html = renderToStaticMarkup(React.createElement(GameContext.Provider, { value: { state, dispatch: () => {}, derived: {}, vkUser: null, isLoading: false, serverMode: false } }, React.createElement(StoreModal, { onClose: () => {} })));
  assert.doesNotMatch(html, /Кастет выжившего|shop_knuckles/);
  // Store previews are cropped from the clean weapon-only layers.
  for (const item of SHOP_WEAPONS) {
    const preview = heldWeaponPreviewPath(item.weapon.id);
    assert.ok(preview, item.weapon.id);
    assert.ok(html.includes(preview), item.weapon.id);
    await access(`public${preview}`);
  }
  assert.ok(html.includes('/weapon/rusty_crowbar.jpg')); assert.equal(JSON.stringify(state), before);
});
