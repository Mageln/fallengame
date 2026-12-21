import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const {
  CHARACTER_PART_ORDER, CHARACTER_JOINTS, SUIT_PART_BANDS, CLOTHING_ART_BASE,
  bodyPartPath, bodyLayers, clothingLayers, cuffLayers, characterLayers,
} = await vite.ssrLoadModule('/src/game/characterParts.ts');
const { heldWeaponHandPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
const { SUIT_IDS } = await vite.ssrLoadModule('/src/game/clothingVisuals.ts');
const { SHOP_CLOTHING, SHOP_SUITS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
const { WEAPONS } = await vite.ssrLoadModule('/src/game/constants.ts');
const { SHOP_WEAPONS } = await vite.ssrLoadModule('/src/game/shopCatalog.ts');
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

  // The shared right hand is a separate mirrored overlay, not a body-part layer.
  assert.equal(heldWeaponHandPath('shop_m4a4'), '/characters/parts/hand_right.png');
  await fullSize(heldWeaponHandPath('shop_m4a4'), 'shared right hand');
  assert.equal(heldWeaponHandPath('unknown'), undefined);
});

test('joints stay inside the 402×600 frame', () => {
  for (const [name, [x, y]] of Object.entries(CHARACTER_JOINTS)) {
    assert.ok(x > 0 && x < 402, name);
    assert.ok(y > 0 && y < 600, name);
  }
});

test('every weapon uses a clean prop layer and the same separate right hand', async () => {
  const all = [...WEAPONS, ...SHOP_WEAPONS.map(entry => entry.weapon)];
  assert.equal(all.length, 25);
  const { heldWeaponPath } = await vite.ssrLoadModule('/src/game/heldWeapon.ts');
  for (const weapon of all) {
    const path = heldWeaponPath(weapon.id);
    assert.ok(path, weapon.id);
    await fullSize(path, `${weapon.id} prop`);
    assert.equal(heldWeaponHandPath(weapon.id), '/characters/parts/hand_right.png', weapon.id);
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
  assert.equal(clothingLayers(['shop_boots'])[0]?.src, '/characters/clothing/mil_scout_feet.png');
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
