import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
after(() => vite.close());
const { SHOP_CLOTHING, SHOP_FREE_MODE, shopPrice, clothingSlot } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const { gameReducer, hydrateState } = await vite.ssrLoadModule('/src/game/reducer.ts');
const { createInitialState } = await vite.ssrLoadModule('/src/game/initialState.ts');
const { equippedClothingVisuals, clothingVisualPath } = await vite.ssrLoadModule('/src/game/clothingVisuals.ts');
const { ClothingLayers } = await vite.ssrLoadModule('/src/components/ClothingLayers.tsx');
const { CanvasCharacterLayers } = await vite.ssrLoadModule('/src/components/FallenCanvas/CanvasCharacterLayers.tsx');
const { LOCATIONS, ROOM_SKINS, resolveBackground } = await vite.ssrLoadModule('/src/game/constants.ts');
const { drawCharacter } = await vite.ssrLoadModule('/src/components/FallenCanvas/drawCharacter.ts');
const act = (s, type, args) => gameReducer(s, { type, ...args });

test('clothing catalog keeps legacy items working and sells two military sets by parts', async () => {
  const { shopClothingEntries, isLegacyClothingId } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
  assert.equal(SHOP_CLOTHING.length, 28);
  const military = shopClothingEntries();
  assert.equal(military.length, 8);
  for (const slot of ['head', 'body', 'legs', 'feet']) {
    assert.equal(SHOP_CLOTHING.filter(e => e.slot === slot && !e.item.id.startsWith('mil_')).length, 5);
    assert.equal(military.filter(e => e.slot === slot).length, 2);
  }
  for (const entry of military) {
    assert.deepEqual(entry.currencies, ['gold', 'premium']);
    assert.equal(entry.effect, undefined);
    // В магазине показывается очищенное превью только с одеждой, без частей тела.
    assert.equal(entry.image, `/characters/parts/shop_${entry.item.id}.png`);
    const preview = await readFile(`public${entry.image}`);
    assert.equal(preview.readUInt32BE(16), 256); assert.equal(preview.readUInt32BE(20), 256);
    const cleanPath = clothingVisualPath(entry.item.id);
    assert.equal(cleanPath, `/characters/parts/clean_${entry.item.id}.png`);
    const clean = await readFile(`public${cleanPath}`);
    assert.equal(clean.readUInt32BE(16), 402); assert.equal(clean.readUInt32BE(20), 600);
    assert.notEqual(cleanPath, `/characters/clothing/${entry.item.id}.png`, 'одежда не должна использовать исходную картинку с телом');
    if (entry.slot === 'head') {
      assert.notEqual(entry.image, `/characters/clothing/${entry.item.id}.png`);
    }
  }
  assert.ok(isLegacyClothingId('shop_cap')); assert.ok(!isLegacyClothingId('mil_scout_body'));
  assert.deepEqual(new Set(SHOP_CLOTHING.map(e => e.slot)), new Set(['head', 'body', 'legs', 'feet']));
  assert.equal(clothingSlot('shop_pants'), 'legs'); assert.equal(clothingSlot('shop_boots'), 'feet');
  for (const item of SHOP_CLOTHING) {
    // В бесплатном режиме витрина отдаёт нулевую цену; исходные цены остаются в каталоге.
    for (const currency of item.currencies) {
      assert.ok(currency in shopPrice(item.price));
      assert.ok(SHOP_FREE_MODE ? shopPrice(item.price)[currency] === 0 : item.price[currency] > 0);
    }
    // В бесплатном режиме любой предмет можно взять за любую валюту.
    if (item.effect) assert.deepEqual(item.currencies, SHOP_FREE_MODE ? ['gold', 'premium'] : ['premium']);
    await access(`public${item.image}`);
  }
  for (const id of equippedClothingVisuals(SHOP_CLOTHING.filter(e => !e.item.id.startsWith('mil_')).map(e => e.item.id))) {
    const path = clothingVisualPath(id);
    if (path.endsWith('.svg')) {
      const svg = await readFile(`public${path}`, 'utf8');
      assert.match(svg, /viewBox="0 0 402 600"/);
    } else {
      const png = await readFile(`public${path}`);
      assert.equal(png.readUInt32BE(16), 402);
      assert.equal(png.readUInt32BE(20), 600);
    }
  }
});

test('military parts purchase, equip, replacement, reload and unequip preserve other slots', () => {
  let state = { ...createInitialState(), gold: 10000 };
  const legacy = act(state, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: 'shop_cap', currency: 'gold' });
  assert.equal(legacy.gold, state.gold); assert.equal(legacy.inventory.length, 0);
  for (const id of ['mil_scout_head', 'mil_scout_body', 'mil_scout_legs', 'mil_scout_feet', 'mil_assault_body']) {
    const price = SHOP_CLOTHING.find(e => e.item.id === id).price.gold;
    const before = state.gold;
    state = act(state, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: id, currency: 'gold' });
    assert.equal(state.gold, before - price);
    const again = act(state, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: id, currency: 'gold' });
    assert.equal(again.gold, state.gold);
  }
  for (const id of ['mil_scout_head', 'mil_scout_body', 'mil_scout_legs', 'mil_scout_feet']) {
    state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === id) });
  }
  assert.deepEqual(new Set(state.equipmentIds.filter(id => id.startsWith('mil_'))), new Set(['mil_scout_head', 'mil_scout_body', 'mil_scout_legs', 'mil_scout_feet']));
  state = hydrateState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(equippedClothingVisuals(state.equipmentIds), ['mil_scout_legs', 'mil_scout_feet', 'mil_scout_body', 'mil_scout_head']);
  state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === 'mil_assault_body') });
  assert.ok(!state.equipmentIds.includes('mil_scout_body')); assert.ok(state.equipmentIds.includes('mil_assault_body'));
  assert.ok(state.equipmentIds.includes('mil_scout_legs')); assert.ok(state.equipmentIds.includes('mil_scout_feet'));
  state = act(state, 'UNEQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === 'mil_scout_legs') });
  assert.ok(!equippedClothingVisuals(state.equipmentIds).includes('mil_scout_legs'));
});

test('character overlay renders only equipped known items in matching order and coordinates', () => {
  const ids = ['shop_boots', 'shop_pants', 'not-a-real-asset'];
  const html = renderToStaticMarkup(React.createElement(ClothingLayers, { equipmentIds: ids, className: 'layer' }));
  assert.match(html, /shop_pants.svg/); assert.match(html, /shop_boots.svg/); assert.doesNotMatch(html, /not-a-real-asset/);
  const calls = []; const ctx = { drawImage: (...args) => calls.push(args) };
  const character = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const body = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const pants = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const p = { x: 10, y: 20, width: 201, height: 300 };
  drawCharacter(ctx, p, character, '#fff', [
    { image: body, part: 'torso', kind: 'body' },
    { image: pants, part: 'legs', kind: 'clothing', itemId: 'legs_traveler' },
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], body, 'Canvas renders body parts but not DOM clothing');
});

test('new room backgrounds exist and existing room skin IDs resolve to new images', async () => {
  for (const item of [...LOCATIONS, ...ROOM_SKINS]) await access(`public/${item.bg}`);
  assert.equal(resolveBackground('location1', {}, ['location1']), 'backgrounds/shelter.jpg');
  assert.equal(resolveBackground('location4', { location4: 'l4_lab' }, ['location1', 'location4']), 'backgrounds/laboratory.jpg');
  await access('public/backgrounds/battle.jpg');
});


test('military parts sell for either currency with balance checks; legacy items are withdrawn', () => {
  for (const entry of SHOP_CLOTHING.filter(e => e.item.id.startsWith('mil_'))) {
    for (const currency of ['gold', 'premium']) {
      const balanceField = currency === 'gold' ? 'gold' : 'premiumGold';
      const initial = { ...createInitialState(), gold: 100000, premiumGold: 100000 };
      const insufficient = act({ ...initial, [balanceField]: entry.price[currency] - 1 }, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: entry.item.id, currency });
      assert.ok(!insufficient.inventory.some(item => item.itemId === entry.item.id));
      let state = act(initial, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: entry.item.id, currency });
      assert.equal(state[balanceField], initial[balanceField] - entry.price[currency]);
      state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(item => item.itemId === entry.item.id) });
      state = hydrateState(JSON.parse(JSON.stringify(state)));
      assert.ok(state.equipmentIds.includes(entry.item.id));
      assert.ok(equippedClothingVisuals(state.equipmentIds).includes(entry.item.id));
    }
  }
  const initial = { ...createInitialState(), gold: 100000, premiumGold: 100000 };
  for (const entry of SHOP_CLOTHING.filter(e => !e.item.id.startsWith('mil_'))) {
    for (const currency of ['gold', 'premium']) {
      const rejected = act(initial, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: entry.item.id, currency });
      assert.equal(rejected.gold, initial.gold); assert.equal(rejected.premiumGold, initial.premiumGold);
    }
  }
});

test('premium clothes glow in the DOM overlay while Canvas draws only the body', () => {
  const html = renderToStaticMarkup(React.createElement(ClothingLayers, { equipmentIds: ['head_volt', 'legs_cosmic'], className: 'layer' }));
  assert.equal((html.match(/animated-clothing/g) ?? []).length, 2);
  assert.match(html, /--clothing-glow:#4cdfff/); assert.match(html, /--clothing-glow:#d88fff/);
  const body = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const item = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const calls = []; const ctx = { drawImage: (...args) => calls.push(args) };
  drawCharacter(ctx, { x: 0, y: 0, width: 201, height: 300 }, body, '#fff', [
    { image: body, part: 'torso', kind: 'body' },
    { image: item, part: 'head', kind: 'clothing', itemId: 'head_volt' },
  ]);
  assert.deepEqual(calls.map(call => call[0]), [body]);

  const layerHtml = renderToStaticMarkup(React.createElement(CanvasCharacterLayers, {
    layerRootRef: { current: null }, frameRef: { current: null }, artworkRef: { current: null },
    partLayers: [
      { image: body, part: 'torso', kind: 'body' },
      { image: item, part: 'head', kind: 'clothing', itemId: 'head_volt' },
    ],
    cuffImages: [], clothingImages: [], heldWeaponImage: null, capImage: null,
  }));
  assert.match(layerHtml, /data-item-id="head_volt"/);
  assert.match(layerHtml, /data-character-layer="headwear"/);
  assert.match(layerHtml, /animated-clothing/);
  assert.match(layerHtml, /--clothing-glow:#4cdfff/);
});

test('base-body canvas renderer never draws equipped clothing or cuffs', () => {
  const ctxCalls = [];
  const ctx = { drawImage: (...args) => ctxCalls.push(args) };
  const image = () => ({ complete: true, naturalWidth: 402, naturalHeight: 600 });
  const body = image(); const torso = image(); const sleeve = image(); const cuff = image();
  drawCharacter(ctx, { x: 0, y: 0, width: 201, height: 300 }, image(), '#fff', [
    { image: body, part: 'torso', kind: 'body' },
    { image: torso, part: 'torso', kind: 'clothing', itemId: 'body_toxic' },
    { image: sleeve, part: 'forearm_right', kind: 'clothing', itemId: 'body_toxic' },
    { image: cuff, part: 'forearm_right', kind: 'clothing', itemId: 'body_toxic' },
  ]);
  assert.deepEqual(ctxCalls.map(call => call[0]), [body]);
});

test('game DOM layers stack clothing, clean weapon, shared hand, cuff, then cap', async () => {
  const image = (src, clothingId) => ({
    src,
    currentSrc: src,
    complete: true,
    naturalWidth: 402,
    naturalHeight: 600,
    dataset: clothingId ? { clothingId } : {},
  });
  const body = image('/characters/parts/torso.png');
  const pants = image('/characters/parts/cloth_legs_traveler_thigh_left.png');
  const jacket = image('/characters/parts/cloth_body_toxic_torso.png');
  const suitEffect = image('/characters/clothing/suit_fire_lines.webp', 'suit_fire_lines');
  const cap = { ...image('/characters/survivor-cap-v2.png'), naturalWidth: 512, naturalHeight: 253 };
  const weapon = image('/characters/weapons/shop_m4a4.png');
  const weaponHand = image('/characters/parts/hand_right.png');
  const cuff = image('/characters/parts/cloth_body_toxic_cuff.png');
  const html = renderToStaticMarkup(React.createElement(CanvasCharacterLayers, {
    layerRootRef: { current: null }, frameRef: { current: null }, artworkRef: { current: null },
    partLayers: [
      { image: body, part: 'torso', kind: 'body' },
      { image: pants, part: 'thigh_left', kind: 'clothing', itemId: 'legs_traveler' },
      { image: jacket, part: 'torso', kind: 'clothing', itemId: 'body_toxic' },
    ],
    cuffImages: [{ image: cuff, part: 'cuff', kind: 'clothing', itemId: 'body_toxic' }],
    clothingImages: [suitEffect],
    heldWeaponImage: weapon,
    heldWeaponHandImage: weaponHand,
    capImage: cap,
  }));
  const order = [...html.matchAll(/data-character-layer="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(order, ['clothing', 'clothing', 'clothing', 'weapon', 'weapon-hand', 'cuff', 'cap']);
  assert.ok(!html.includes('/characters/parts/torso.png'), 'the base body remains on canvas');
  assert.ok(html.includes('/characters/parts/cloth_legs_traveler_thigh_left.png'));
  assert.ok(html.includes('/characters/parts/cloth_body_toxic_torso.png'));
  assert.ok(html.includes('/characters/clothing/suit_fire_lines.webp'));
  assert.match(html, /--clothing-glow:#a1ff42/);
  assert.match(html, /--clothing-glow:#ff6423/);
  assert.ok(html.includes('/characters/parts/hand_right.png'));
  assert.ok(html.indexOf('data-character-layer="weapon"') < html.indexOf('data-character-layer="weapon-hand"'));
  assert.ok(html.indexOf('data-character-layer="weapon-hand"') < html.indexOf('data-character-layer="cuff"'));
  assert.ok(html.indexOf('data-character-layer="cuff"') < html.indexOf('data-character-layer="cap"'));
  assert.match(html, /left:35\.323/);
  assert.match(html, /top:2\.833/);
  assert.match(html, /width:19\.900/);
  const layerStyles = await readFile('src/style/PrisonCanvas/PrisonCanvas.module.scss', 'utf8');
  assert.match(layerStyles, /\.characterWeapon \{ z-index: 1000; \}/);
  assert.match(layerStyles, /\.characterWeaponHand \{ z-index: 1050; \}/);
  assert.match(layerStyles, /\.characterCuff \{ z-index: 1100; \}/);
  assert.match(layerStyles, /\.characterCap \{ z-index: 1200; \}/);
});

test('animated suit is bought with either currency and hides clothing only visually', async () => {
  const { SHOP_SUITS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
  const { hasEquippedSuit, clothingEffect } = await vite.ssrLoadModule('/src/game/clothingVisuals.ts');
  const suit = SHOP_SUITS[0];
  assert.equal(suit.item.id, 'suit_fire');
  for (const currency of ['gold', 'premium']) {
    const initial = { ...createInitialState(), gold: 10000, premiumGold: 1000 };
    const balance = currency === 'gold' ? 'gold' : 'premiumGold';
    const short = act({ ...initial, [balance]: suit.price[currency] - 1 }, 'BUY_SHOP_ITEM', { category: 'suit', itemId: suit.item.id, currency });
    assert.equal(short.inventory.length, 0);
    let state = act(initial, 'BUY_SHOP_ITEM', { category: 'suit', itemId: suit.item.id, currency });
    assert.equal(state[balance], initial[balance] - suit.price[currency]);
    assert.equal(act(state, 'BUY_SHOP_ITEM', { category: 'suit', itemId: suit.item.id, currency })[balance], state[balance]);
    state = act(state, 'BUY_SHOP_ITEM', { category: 'clothing', itemId: 'mil_scout_body', currency: 'gold' });
    state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === 'mil_scout_body') });
    state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === suit.item.id) });
    assert.ok(state.equipmentIds.includes('mil_scout_body'));
    assert.ok(hasEquippedSuit(state.equipmentIds));
    assert.deepEqual(equippedClothingVisuals(state.equipmentIds), ['suit_fire', 'suit_fire_lines']);
    state = hydrateState(JSON.parse(JSON.stringify(state)));
    assert.ok(state.equipmentIds.includes('suit_fire'));
    state = act(state, 'EQUIP_ITEM', { slotIndex: state.inventory.findIndex(s => s.itemId === suit.item.id) });
    assert.ok(!hasEquippedSuit(state.equipmentIds));
    assert.deepEqual(equippedClothingVisuals(state.equipmentIds), ['mil_scout_body']);
  }
  const html = renderToStaticMarkup(React.createElement(ClothingLayers, { equipmentIds: ['shop_cap', 'suit_fire'], className: 'layer' }));
  assert.match(html, /suit_fire.png/); assert.match(html, /suit_fire_lines.webp/);
  assert.doesNotMatch(html, /animated-clothing/); assert.doesNotMatch(html, /animated-embers/);
  assert.equal(clothingEffect('suit_fire_lines'), undefined);
  const png = await readFile(`public${clothingVisualPath('suit_fire')}`);
  assert.equal(png.readUInt32BE(16), 402); assert.equal(png.readUInt32BE(20), 600);
  const webp = await readFile(`public${clothingVisualPath('suit_fire_lines')}`);
  assert.equal(webp.subarray(0, 4).toString(), 'RIFF'); assert.equal(webp.subarray(8, 12).toString(), 'WEBP');
  assert.ok(webp.includes(Buffer.from('ANIM')), 'линии должны мигать за счёт анимации внутри файла');
});

test('Canvas never draws suit, effect, cap, weapon, or cuff layers', async () => {
  const calls = [];
  const ctx = { drawImage: (...args) => calls.push(args) };
  const image = { complete: true, naturalWidth: 402, naturalHeight: 600 };
  const suit = { ...image };
  const lines = { ...image };
  drawCharacter(ctx, { x: 0, y: 0, width: 201, height: 300 }, image, '#fff', [
    { image, part: 'torso', kind: 'body' },
    { image: suit, part: 'torso', kind: 'clothing', itemId: 'suit_fire' },
    { image: lines, part: 'torso', kind: 'clothing', itemId: 'suit_fire_lines' },
  ]);
  assert.deepEqual(calls.map(call => call[0]), [image]);
  const source = await readFile('src/components/FallenCanvas/drawCharacter.ts', 'utf8');
  assert.doesNotMatch(source, /heldWeaponImage|clothingImages|capImage|cuffLayers/);
});

test('suit effects and the rest of the outfit use the shared DOM frame in combat', async () => {
  const source = await readFile('src/components/FallenCanvas/useCanvas.ts', 'utf8');
  const fight = await readFile('src/components/FallenCanvas/drawBossFight.ts', 'utf8');
  const layers = await readFile('src/components/FallenCanvas/CanvasCharacterLayers.tsx', 'utf8');
  const canvasTypes = await readFile('src/components/FallenCanvas/canvasTypes.ts', 'utf8');
  assert.match(source, /getFightPlayerPose\(w, h, characterImage, performance\.now\(\), fightAnim\.playerAttackAt, fightAnim\.playerHitAt\)/);
  assert.match(source, /layerFrame\.style\.transformOrigin/);
  assert.match(fight, /art\?\.bodyParts \?\? \[\]/);
  assert.doesNotMatch(source, /heldWeaponImage|clothingImages|capImage|cuffImages/);
  assert.doesNotMatch(canvasTypes, /heldWeaponImage|clothingImages|capImage|cuffImages/);
  assert.match(layers, /effectImages = clothingImages\.filter\(image => isSuitLines/);
  assert.match(layers, /animated-clothing/);
  assert.doesNotMatch(source, /suitLinesRect|drawCharacter\(ctx, characterPosition, characterImage, appearanceColor, capImage, clothingImages/);
});

test('skill cards ship painted icons, preload them and show them in the profile', async () => {
  const { SKILL_DEFS } = await vite.ssrLoadModule('/src/game/profileSkills.ts');
  const { GAME_IMAGES } = await vite.ssrLoadModule('/src/game/gameAssets.ts');
  assert.deepEqual(SKILL_DEFS.map(skill => skill.id), ['fist', 'weapon', 'block', 'heal']);
  for (const skill of SKILL_DEFS) {
    assert.match(skill.icon, /^\/icon\/skills\/[a-z]+\.webp$/, skill.id);
    const art = await readFile(`public${skill.icon}`);
    assert.equal(art.subarray(0, 4).toString(), 'RIFF'); assert.equal(art.subarray(8, 12).toString(), 'WEBP');
    assert.ok(art.length > 4000, `${skill.id} art is not a placeholder`);
    assert.ok(GAME_IMAGES.includes(skill.icon), `preload ${skill.id}`);
  }
  // Карточка навыка берёт картинку из описания навыка, а макс. уровень подсвечивается.
  const panel = await readFile('src/panels/SurvivorProfile.tsx', 'utf8');
  assert.match(panel, /<img src=\{skill\.icon\} alt="" \/>/);
  assert.match(panel, /skillMaxed/);
  const css = await readFile('src/style/SurvivorProfile.module.scss', 'utf8');
  assert.match(css, /\.skill img \{[^}]*width: 72px/);
});

test('leaderboard stays compact in panels and opens as an overlay', async () => {
  const { Leaderboard } = await vite.ssrLoadModule('/src/components/Leaderboard.tsx');
  const html = renderToStaticMarkup(React.createElement(Leaderboard, { kind: 'boss', serverMode: false }));
  assert.match(html, /aria-expanded="false"/); assert.match(html, /РЕЙТИНГ/); assert.doesNotMatch(html, /<ol/);
  const arena = renderToStaticMarkup(React.createElement(Leaderboard, { kind: 'arena', serverMode: true }));
  assert.match(arena, /ПОБЕДЫ НА АРЕНЕ/); assert.doesNotMatch(arena, /<ol/);
});

test('load screen renders the animated splash with sparks and progress', async () => {
  const { LoadScreen } = await vite.ssrLoadModule('/src/components/LoadScreen.tsx');
  const html = renderToStaticMarkup(React.createElement(LoadScreen, { done: false }));
  assert.match(html, /ПОСЛЕДНИЙ РУБЕЖ/); assert.match(html, /role="status"/);
  assert.equal((html.match(/spark/g) ?? []).length >= 16, true);
  assert.match(html, /--spark-delay/);
  assert.match(html, /campfire\.webp/);
  const { access } = await import('node:fs/promises');
  await access('public/campfire.webp'); await access('public/campfire.png');
});
