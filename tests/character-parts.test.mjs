import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const {
  CHARACTER_PART_ORDER, CHARACTER_JOINTS, SUIT_PART_BANDS,
  bodyPartPath, bodyLayers, clothingLayers, weaponHandPath, weaponHandLayer, characterLayers,
} = await vite.ssrLoadModule('/src/game/characterParts.ts');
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
  // Кисть правой руки приходит из файла оружия, поэтому в общий порядок не входит.
  assert.ok(!CHARACTER_PART_ORDER.includes('hand_right'));
  for (const part of [...CHARACTER_PART_ORDER, 'hand_right']) {
    await fullSize(bodyPartPath(part), part);
  }
  assert.equal(bodyLayers().length, CHARACTER_PART_ORDER.length);
  assert.equal(bodyLayers()[0].part, 'torso');
  assert.equal(bodyLayers().at(-1).part, 'head');
  assert.deepEqual(characterLayers([]), bodyLayers());
});

test('joints stay inside the 402×600 frame', () => {
  for (const [name, [x, y]] of Object.entries(CHARACTER_JOINTS)) {
    assert.ok(x > 0 && x < 402, name);
    assert.ok(y > 0 && y < 600, name);
  }
});

test('the arm holding a weapon has its own shoulder, forearm and hand for every weapon', async () => {
  const all = [...WEAPONS, ...SHOP_WEAPONS.map(entry => entry.weapon)];
  assert.equal(all.length, 25);
  for (const weapon of all) {
    const hand = weaponHandPath(weapon.id);
    assert.ok(hand, weapon.id);
    await fullSize(hand, `${weapon.id} hand`);
    const layer = weaponHandLayer(weapon.id);
    assert.equal(layer.part, 'hand_right');
    // Файл оружия остаётся на месте: ствол лежит в тех же координатах, что и кисть.
    await fullSize(`/characters/weapons/${weapon.id}.png`, weapon.id);
  }
  assert.equal(weaponHandPath('__proto__'), undefined);
  assert.equal(weaponHandPath('../weapon'), undefined);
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

test('parts are drawn in the same frame as a whole sprite, so the character is not squeezed', async () => {
  const { drawCharacter, getHeldWeaponPosition } = await vite.ssrLoadModule('/src/components/FallenCanvas/drawCharacter.ts');
  const { getVisibleBounds } = await vite.ssrLoadModule('/src/components/FallenCanvas/iconBounds.ts');
  const image = () => ({ complete: true, naturalWidth: 402, naturalHeight: 600 });
  const sprite = image();
  const position = { x: 296, y: 374, width: 207, height: 540 };
  const calls = []; const ctx = { drawImage: (...args) => calls.push(args) };
  drawCharacter(ctx, position, sprite, '#fff', null, [], null, [{ image: image(), part: 'torso' }]);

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
  const { compositeParts, isWeaponHand, PART_FRAME_WIDTH, PART_FRAME_HEIGHT } = await vite.ssrLoadModule('/src/components/partComposite.ts');
  const image = () => ({ complete: true, naturalWidth: 402, naturalHeight: 600 });
  const torso = { image: image(), part: 'torso' };
  const head = { image: image(), part: 'head' };
  const hand = { image: image(), part: 'hand_right' };
  // В node нет canvas: функция обязана вернуть null, а не упасть.
  assert.equal(compositeParts([torso, head]), null);
  // Кисть с оружием не входит в общий слой — она рисуется поверх оружия.
  assert.equal(isWeaponHand(hand), true);
  assert.equal(isWeaponHand(torso), false);
  assert.equal(PART_FRAME_WIDTH, 402);
  assert.equal(PART_FRAME_HEIGHT, 600);
});
