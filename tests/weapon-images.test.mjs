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
const { heldWeaponPreviewPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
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
  assert.equal(weaponImage('__proto__'), undefined);
  assert.equal(weaponImage('../../something'), undefined);
});

test('every supported weapon has its own full-frame hand layer', async () => {
  const ids = new Set([...SHOP_WEAPONS.map(item => item.weapon.id), ...WEAPONS.map(weapon => weapon.id)]);
  assert.equal(ids.size, 25);
  for (const id of ids) {
    const image = await readFile(`tools/weapon-layers/hands/${id}.png`);
    assert.equal(image.subarray(1, 4).toString(), 'PNG', id);
    assert.equal(image.readUInt32BE(16), 402, `${id} hand width`);
    assert.equal(image.readUInt32BE(20), 600, `${id} hand height`);
  }
});

test('shop weapons keep full-frame gameplay sprites and tight standalone previews', async () => {
  for (const { weapon } of SHOP_WEAPONS) {
    const gameSprite = await readFile(`public/characters/weapons/${weapon.id}.png`);
    assert.equal(gameSprite.subarray(1, 4).toString(), 'PNG', `${weapon.id} gameplay sprite`);
    assert.equal(gameSprite.readUInt32BE(16), 402, `${weapon.id} gameplay width`);
    assert.equal(gameSprite.readUInt32BE(20), 600, `${weapon.id} gameplay height`);

    const preview = await readFile(`public/characters/weapons/hand/${weapon.id}.png`);
    assert.equal(preview.subarray(1, 4).toString(), 'PNG', `${weapon.id} preview`);
    const width = preview.readUInt32BE(16);
    const height = preview.readUInt32BE(20);
    assert.ok(width > 0 && width < 402, `${weapon.id} preview width ${width}`);
    assert.ok(height > 0 && height < 600, `${weapon.id} preview height ${height}`);
  }
});

test('weapon component displays its picture and keeps a fallback for unknown saved weapons', () => {
  const html = renderToStaticMarkup(React.createElement(WeaponImage, { weapon: SHOP_WEAPONS[0].weapon }));
  assert.match(html, /\/weapon\/shop_knuckles.jpg/); assert.match(html, /Кастет выжившего/);
  const fallback = renderToStaticMarkup(React.createElement(WeaponImage, { weapon: { id: 'old_unknown', name: 'Неизвестное оружие', icon: '⚔' } }));
  assert.match(fallback, /Неизвестное оружие/); assert.match(fallback, /⚔/);
});

test('shop displays new images and legacy owned weapons without changing the game state', async () => {
  const state = createInitialState();
  state.storedWeapons = [WEAPONS.find(w => w.id === 'rusty_crowbar')];
  const before = JSON.stringify(state);
  const html = renderToStaticMarkup(React.createElement(GameContext.Provider, { value: { state, dispatch: () => {}, derived: {}, vkUser: null, isLoading: false, serverMode: false } }, React.createElement(StoreModal, { onClose: () => {} })));
  // В магазине карточка оружия показывает руку с оружием, а не плоскую иконку:
  // так видно, как ствол сидит в руке при надевании.
  for (const item of SHOP_WEAPONS) {
    const preview = heldWeaponPreviewPath(item.weapon.id);
    assert.ok(preview, item.weapon.id);
    assert.ok(html.includes(preview), item.weapon.id);
    await access(`public${preview}`);
  }
  assert.ok(html.includes('/weapon/rusty_crowbar.jpg')); assert.equal(JSON.stringify(state), before);
});
