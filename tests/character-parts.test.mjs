import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const {
  CHARACTER_PART_ORDER, CHARACTER_JOINTS, SUIT_PART_BANDS, CLOTHING_ART_BASE,
  bodyPartPath, bodyLayers, clothingLayers, cuffLayers, characterLayers, headwearLayers,
} = await vite.ssrLoadModule('/src/game/characterParts.ts');
const { heldWeaponHandPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
const { SUIT_IDS } = await vite.ssrLoadModule('/src/game/clothingVisuals.ts');
const { SHOP_CLOTHING, SHOP_SUITS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const { WEAPONS } = await vite.ssrLoadModule('/src/game/constants.ts');
const { SHOP_WEAPONS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const { CharacterParts } = await vite.ssrLoadModule('/src/components/CharacterParts.tsx');
await vite.close();

const png = async path => {
  const buf = await readFile(`public${path}`);
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${path} должен быть PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), size: buf.length };
};

const fullSize = async (path, label) => {
  const file = await png(path);
  assert.equal(file.width, 402, label);
  assert.equal(file.height, 600, label);
  assert.ok(file.size > 400, `${label} не должен быть пустым`);
};

const decodeRgba = async path => {
  const buf = await readFile(`public${path}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(buf[24], 8, `${path} should use 8-bit channels`);
  assert.equal(buf[25], 6, `${path} should use RGBA pixels`);
  assert.equal(buf[28], 0, `${path} should not be interlaced`);
  const chunks = [];
  for (let offset = 8; offset < buf.length;) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') chunks.push(buf.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = Buffer.alloc(height * stride);
  let source = 0;
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y += 1) {
    const filter = raw[source++];
    const row = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? pixels[row + x - 4] : 0;
      const up = y > 0 ? pixels[row - stride + x] : 0;
      const upperLeft = y > 0 && x >= 4 ? pixels[row - stride + x - 4] : 0;
      const predictor = filter === 1 ? left
        : filter === 2 ? up
          : filter === 3 ? Math.floor((left + up) / 2)
            : filter === 4 ? paeth(left, up, upperLeft) : 0;
      assert.ok(filter >= 0 && filter <= 4, `${path} has an unsupported PNG filter`);
      pixels[row + x] = (raw[source++] + predictor) & 0xff;
    }
  }
  return { width, height, pixels };
};

const alphaBounds = ({ width, height, pixels }) => {
  let left = width, top = height, right = -1, bottom = -1, opaque = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!pixels[(y * width + x) * 4 + 3]) continue;
      opaque += 1;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
  }
  return opaque ? { left, top, right: right + 1, bottom: bottom + 1, opaque } : null;
};

test('character model is split into separate body parts drawn in a fixed order', async () => {
  assert.equal(CHARACTER_PART_ORDER.length, 13);
  assert.equal(new Set(CHARACTER_PART_ORDER).size, CHARACTER_PART_ORDER.length);
  // Правая кисть не входит в тело: для оружия она выводится отдельным общим слоем.
  assert.ok(!CHARACTER_PART_ORDER.includes('hand_right'));
  for (const part of CHARACTER_PART_ORDER) {
    await fullSize(bodyPartPath(part), part);
  }
  assert.equal(bodyLayers().length, CHARACTER_PART_ORDER.length);
  assert.equal(bodyLayers()[0].part, 'torso');
  assert.equal(bodyLayers().at(-1).part, 'head');
  assert.deepEqual(characterLayers([]), bodyLayers());

  const unarmedBody = bodyLayers(true);
  assert.equal(unarmedBody.length, CHARACTER_PART_ORDER.length + 1);
  const handIndex = unarmedBody.findIndex(layer => layer.part === 'hand_right');
  assert.equal(unarmedBody[handIndex - 1].part, 'forearm_right');
  assert.equal(unarmedBody[handIndex + 1].part, 'head');
  assert.equal(unarmedBody[handIndex].src, '/characters/parts/hand_right.png');
  assert.equal(characterLayers([], true).some(layer => layer.part === 'hand_right'), true);
  assert.equal(characterLayers([], false).some(layer => layer.part === 'hand_right'), false);

  // Each weapon composite already contains its gripping hand; no extra fist is overlaid.
  assert.equal(heldWeaponHandPath('shop_m4a4'), undefined);
  await fullSize(bodyPartPath('hand_right'), 'unarmed right hand');
  assert.equal(heldWeaponHandPath('unknown'), undefined);
});

test('the complete unarmed sprite differs from the handless weapon body only at the right fist', async () => {
  const full = await decodeRgba('/pers1.png');
  const handless = await decodeRgba('/characters/survivor-no-right-hand.png');
  assert.equal(full.width, handless.width);
  assert.equal(full.height, handless.height);
  let count = 0, left = full.width, top = full.height, right = -1, bottom = -1;
  for (let y = 0; y < full.height; y += 1) {
    for (let x = 0; x < full.width; x += 1) {
      const offset = (y * full.width + x) * 4;
      if (full.pixels.subarray(offset, offset + 4).equals(handless.pixels.subarray(offset, offset + 4))) continue;
      count += 1;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
  }
  assert.ok(count > 1000, 'the original fist is present in the unarmed sprite');
  assert.deepEqual({ left, top, right: right + 1, bottom: bottom + 1 }, {
    left: 248, top: 307, right: 286, bottom: 344,
  }, 'the body sprites differ only by the removed hand, not a baked weapon');
});

test('joints stay inside the 402×600 frame', () => {
  for (const [name, [x, y]] of Object.entries(CHARACTER_JOINTS)) {
    assert.ok(x > 0 && x < 402, name);
    assert.ok(y > 0 && y < 600, name);
  }
});

test('every weapon uses its authored composite with its own gripping hand', async () => {
  const all = [...WEAPONS, ...SHOP_WEAPONS.map(entry => entry.weapon)];
  assert.equal(all.length, 24);
  const { heldWeaponPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
  for (const weapon of all) {
    const path = heldWeaponPath(weapon.id);
    assert.ok(path, weapon.id);
    await fullSize(path, `${weapon.id} composite`);
    assert.equal(heldWeaponHandPath(weapon.id), undefined, weapon.id);
    await assert.rejects(readFile(`public/characters/parts/weapon_${weapon.id}_hand_right.png`), undefined, weapon.id);
  }
});

test('both suits are cut into the same parts as the body, so sleeves follow the arm', async () => {
  for (const suit of SUIT_IDS) {
    const layers = clothingLayers([suit]);
    assert.ok(layers.length >= 10, suit);
    for (const layer of layers) {
      assert.ok(CHARACTER_PART_ORDER.includes(layer.part), `${suit}:${layer.part}`);
      await fullSize(layer.src, `${suit}:${layer.part}`);
    }
    // Костюм закрывает торс, обе руки и ноги — это его смысл.
    for (const part of ['torso', 'upper_arm_left', 'forearm_left', 'upper_arm_right', 'forearm_right']) {
      assert.ok(layers.some(layer => layer.part === part), `${suit} должен закрывать ${part}`);
    }
  }
  // Полосы костюмов стыкуются без щелей.
  let covered = 0;
  for (const band of Object.values(SUIT_PART_BANDS)) {
    assert.equal(band[0], covered);
    covered = band[1];
  }
  assert.equal(covered, 600);
  assert.equal(SHOP_SUITS.length, 2);
});

test('every item of clothing is cut by the parts of its slot', async () => {
  const slots = { head: ['head'], legs: ['thigh_left', 'shin_left'], feet: ['foot_left'], body: ['torso', 'upper_arm_left'] };
  for (const entry of SHOP_CLOTHING) {
    // Кепка разведчика — отдельный спрайт козырька, его рисует свой слой.
    if (entry.item.id === 'shop_cap') continue;
    const layers = clothingLayers([entry.item.id]);
    assert.ok(layers.length > 0, entry.item.id);
    const parts = layers.map(layer => layer.part);
    for (const expected of slots[entry.slot]) {
      assert.ok(parts.includes(expected), `${entry.item.id} должен красить ${expected}`);
    }
    // Штаны и обувь не трогают кисти: руки остаются телом персонажа.
    if (entry.slot === 'legs' || entry.slot === 'feet') {
      assert.ok(!parts.some(part => part.startsWith('hand')), entry.item.id);
    }
    for (const layer of layers) await fullSize(layer.src, `${entry.item.id}:${layer.part}`);
  }
});

test('headgear is a standalone transparent overlay aligned to the original head', async () => {
  const ids = new Set([
    ...SHOP_CLOTHING.filter(entry => entry.slot === 'head' && entry.item.id !== 'shop_cap').map(entry => entry.item.id),
    'head_inferno', 'head_ranger', 'head_volt', 'shop_helmet',
  ]);
  for (const id of ids) {
    const layers = headwearLayers([id]);
    assert.equal(layers.length, 1, id);
    assert.equal(layers[0].part, 'head', id);
    assert.equal(layers[0].itemId, id, id);
    assert.equal(layers[0].src.startsWith('/characters/parts/cloth_'), true, id);
    await fullSize(layers[0].src, `${id} transparent overlay`);

    const bounds = alphaBounds(await decodeRgba(layers[0].src));
    assert.ok(bounds, `${id} overlay is non-empty`);
    assert.ok(bounds.left >= 135 && bounds.right <= 230, `${id} is aligned over the head: ${JSON.stringify(bounds)}`);
    assert.ok(bounds.top <= 25 && bounds.bottom <= 110, `${id} contains the full headwear, not a replacement face: ${JSON.stringify(bounds)}`);
    assert.ok(bounds.opaque < 6000, `${id} stays a small transparent headwear layer`);
  }

  assert.deepEqual(headwearLayers(['suit_fire', 'shop_cap']), [], 'a full suit keeps its own head artwork');
  const cap = headwearLayers(['shop_cap']);
  assert.deepEqual(cap.map(layer => layer.src), ['/characters/survivor-cap-v2.png']);

  const militaryHelmet = renderToStaticMarkup(React.createElement(CharacterParts, {
    equipmentIds: ['mil_assault_head'], weaponId: 'fist', className: 'character',
  }));
  assert.match(militaryHelmet, /data-character-layer="headwear"/);
  assert.match(militaryHelmet, /src="\/characters\/parts\/cloth_mil_assault_head_head\.png"/);
  assert.doesNotMatch(militaryHelmet, /cloth_shop_helmet_head\.png/);

  const capMarkup = renderToStaticMarkup(React.createElement(CharacterParts, {
    equipmentIds: ['shop_cap'], weaponId: 'fist', className: 'character',
  }));
  assert.match(capMarkup, /data-item-id="shop_cap"/);
  assert.match(capMarkup, /src="\/characters\/survivor-cap-v2\.png"/);
  assert.match(capMarkup, /left:35\.323/);
  assert.match(capMarkup, /top:2\.833/);
  assert.match(capMarkup, /width:19\.900/);
});

test('legacy gear reuses painterly equipment art and outfit layers keep a stable slot order', async () => {
  for (const [itemId, artId] of Object.entries(CLOTHING_ART_BASE)) {
    const legacy = clothingLayers([itemId]);
    const reference = clothingLayers([artId]);
    assert.deepEqual(legacy.map(layer => [layer.part, layer.src]), reference.map(layer => [layer.part, layer.src]), itemId);
    for (const layer of legacy) await fullSize(layer.src, `${itemId}:${layer.part}`);
  }

  const ids = ['mil_assault_head', 'mil_assault_body', 'mil_scout_feet', 'mil_assault_legs'];
  const itemOrder = clothingLayers(ids).map(layer => layer.itemId).filter((id, index, all) => all.indexOf(id) === index);
  assert.deepEqual(itemOrder, ['mil_assault_legs', 'mil_scout_feet', 'mil_assault_body', 'mil_assault_head']);
  const reversed = clothingLayers([...ids].reverse()).map(layer => layer.itemId).filter((id, index, all) => all.indexOf(id) === index);
  assert.deepEqual(reversed, itemOrder, 'gear order must not depend on inventory click order');
  assert.equal(clothingLayers(['shop_armor']).some(layer => layer.part === 'forearm_right'), true);
  assert.equal(cuffLayers(['shop_armor'])[0]?.src, '/characters/parts/cloth_mil_assault_body_cuff.png');
  assert.equal(clothingLayers(['shop_boots'])[0]?.src, '/characters/parts/cloth_mil_scout_feet_foot_left.png');
});

test('cleaned military art keeps only garments and never restores foreign body parts', async () => {
  const alphaAt = async (path, x, y) => {
    const image = await decodeRgba(path);
    return image.pixels[(y * image.width + x) * 4 + 3];
  };
  for (const item of ['mil_scout_body', 'mil_assault_body']) {
    // Ворот открыт: чужой подбородок и шея вырезаны под базовое тело.
    assert.equal(await alphaAt(`/characters/parts/clean_${item}.png`, 181, 110), 0, `${item}: neck`);
    // Кисти рук по бокам не входят в слой одежды.
    assert.equal(await alphaAt(`/characters/parts/clean_${item}.png`, 85, 310), 0, `${item}: left wrist`);
    assert.equal(await alphaAt(`/characters/parts/clean_${item}.png`, 275, 310), 0, `${item}: right wrist`);
  }
  for (const item of ['mil_scout_legs', 'mil_assault_legs']) {
    assert.equal(await alphaAt(`/characters/parts/clean_${item}.png`, 85, 320), 0, `${item}: hands`);
    assert.equal(await alphaAt(`/characters/parts/clean_${item}.png`, 140, 430), 255, `${item}: pants`);
  }
  assert.equal(await alphaAt('/characters/parts/clean_mil_assault_feet.png', 401, 598), 0, 'stray boot pixel');
  // Из кропа шлемов удалена кожа чужого лица, сам шлем остался.
  assert.equal(await alphaAt('/characters/parts/cloth_mil_scout_head_head.png', 181, 61), 255, 'scout helmet band is complete');
  assert.equal(await alphaAt('/characters/parts/cloth_mil_assault_head_head.png', 181, 55), 0, 'assault forehead');
  assert.ok(await alphaAt('/characters/parts/cloth_mil_assault_head_head.png', 181, 30) > 0, 'assault helmet');
  assert.ok(await alphaAt('/characters/parts/cloth_mil_assault_head_head.png', 181, 103) > 0, 'assault chin strap is complete');
  // Верх купола достроен, а не срезан вровень с y=0 исходной карточки.
  for (const src of ['/characters/parts/cloth_mil_scout_head_head.png', '/characters/parts/cloth_mil_assault_head_head.png']) {
    const image = await decodeRgba(src);
    const bounds = alphaBounds(image);
    assert.ok(bounds && bounds.top >= 1 && bounds.top <= 10, `${src} complete dome starts below frame edge: ${JSON.stringify(bounds)}`);
    const rowWidth = y => {
      let width = 0;
      for (let x = bounds.left; x < bounds.right; x += 1) {
        if (image.pixels[(y * image.width + x) * 4 + 3] > 8) width += 1;
      }
      return width;
    };
    const topWidth = rowWidth(bounds.top);
    assert.ok(topWidth <= 20, `${src} dome top is rounded, not a flat cut: ${topWidth}px`);
    assert.ok(rowWidth(bounds.top + 8) > topWidth, `${src} dome widens smoothly from the top`);
  }
});

test('parts are drawn in the same frame as a whole sprite, so the character is not squeezed', async () => {
  const { drawCharacter, getHeldWeaponPosition } = await vite.ssrLoadModule('/src/components/FallenCanvas/drawCharacter.ts');
  const { getVisibleBounds } = await vite.ssrLoadModule('/src/components/FallenCanvas/iconBounds.ts');
  const image = () => ({ complete: true, naturalWidth: 402, naturalHeight: 600 });
  const sprite = image();
  const position = { x: 296, y: 374, width: 207, height: 540 };
  const calls = []; const ctx = { drawImage: (...args) => calls.push(args) };
  drawCharacter(ctx, position, sprite, '#fff', [{ image: image(), part: 'torso' }]);

  // Кадр деталей пересчитывается по тем же видимым границам, что и цельный спрайт.
  const expected = getHeldWeaponPosition(position, getVisibleBounds(sprite), 402, 600);
  const partRect = calls[0].slice(1);
  for (const [index, key] of ['x', 'y', 'width', 'height'].entries()) {
    assert.ok(Math.abs(partRect[index] - expected[key]) < 0.01, `кадр деталей: ${key}`);
  }

  // Главное: по реальному силуэту персонажа (222×578 из кадра 402×600) кадр деталей
  // получается шире прямоугольника силуэта — раньше фигура втискивалась и была сжата.
  const realSilhouette = { x: 70, y: 22, w: 222, h: 578 };
  const frame = getHeldWeaponPosition(position, realSilhouette, 402, 600);
  assert.ok(frame.width > position.width * 1.5, 'кадр деталей не должен сжиматься до ширины силуэта');
  assert.ok(Math.abs(frame.width / 402 * realSilhouette.w - position.width) < 0.01, 'ширина персонажа сохраняется');
  assert.ok(Math.abs(frame.height / 600 * realSilhouette.h - position.height) < 0.01, 'высота персонажа сохраняется');
});

test('body parts are composited into one layer before scaling, so joints show no seams', async () => {
  const { compositeParts, PART_FRAME_WIDTH, PART_FRAME_HEIGHT } = await vite.ssrLoadModule('/src/components/partComposite.ts');
  const image = () => ({ complete: true, naturalWidth: 402, naturalHeight: 600 });
  const torso = { image: image(), part: 'torso' };
  const head = { image: image(), part: 'head' };
  // В node нет canvas: функция обязана вернуть null, а не упасть.
  assert.equal(compositeParts([torso, head]), null);
  assert.equal(PART_FRAME_WIDTH, 402);
  assert.equal(PART_FRAME_HEIGHT, 600);
});

test('sleeve cuff overlays the shared right hand at the wrist', async () => {
  // Манжета закрывает стык рукава с отдельной общей кистью.
  // Старые куртки и броня теперь используют детализированные длинные рукава разведчика/штурмовика.
  for (const ids of [[], ['shop_jacket'], ['shop_armor'], ['body_traveler'], ['suit_oni'], ['suit_fire'], ['mil_scout_body']]) {
    const layers = cuffLayers(ids);
    const hasSleeve = ids.some(id => ['shop_jacket', 'shop_armor', 'body_traveler', 'suit_oni', 'suit_fire', 'mil_scout_body', 'mil_assault_body'].includes(id));
    assert.equal(layers.length, hasSleeve ? 1 : 0, JSON.stringify(ids));
    for (const layer of layers) {
      assert.equal(layer.part, 'forearm_right');
      assert.equal(layer.kind, 'clothing');
      await fullSize(layer.src, 'манжета');
    }
  }
  // Манжета рисуется поверх оружия и кисти; без длинного рукава она не нужна.
  assert.equal(cuffLayers(['shop_pants']).length, 0);
});

test('authored weapon composites keep their grip in the right-hand area', async () => {
  const hand = await decodeRgba('/characters/parts/hand_right.png');
  const handBounds = alphaBounds(hand);
  assert.ok(handBounds, 'unarmed hand is non-empty');
  const posedIds = [
    'shop_bat', 'nailed_bat', 'rusty_crowbar', 'shop_pistol', 'rusty_pistol',
    'shop_deagle', 'shop_m4a4', 'shop_rifle', 'shop_smg', 'shop_awp', 'akm_veteran',
    'ppsh_violin', 'mosin_quiet', 'sawed_off', 'pipe_shotgun', 'nail_launcher',
    'cleaner_flamer',
  ];
  for (const id of posedIds) {
    const prop = await decodeRgba(`/characters/weapons/${id}.png`);
    const bounds = alphaBounds(prop);
    assert.ok(bounds, `${id} prop is non-empty`);
    assert.ok(
      bounds.left < handBounds.right && bounds.right > handBounds.left &&
      bounds.top < handBounds.bottom && bounds.bottom > handBounds.top,
      `${id} overlaps the shared fist: prop ${JSON.stringify(bounds)}, hand ${JSON.stringify(handBounds)}`
    );
    if (id === 'shop_bat' || id === 'nailed_bat' || id === 'rusty_crowbar') {
      assert.ok(bounds.bottom - bounds.top > bounds.right - bounds.left, `${id} is vertical`);
    }
  }
});
