import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
const {
  CHARACTER_PART_ORDER, CHARACTER_JOINTS, SUIT_PART_ORDER, SUIT_PART_BANDS,
  characterPartPath, suitPartPath,
} = await vite.ssrLoadModule('/src/game/characterParts.ts');
const { SUIT_IDS } = await vite.ssrLoadModule('/src/game/clothingVisuals.ts');
await vite.close();

const png = async path => {
  const buf = await readFile(`public${path}`);
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${path} должен быть PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), size: buf.length };
};

test('character model is split into separate parts drawn in a fixed order', async () => {
  assert.equal(CHARACTER_PART_ORDER.length, 11);
  assert.equal(new Set(CHARACTER_PART_ORDER).size, CHARACTER_PART_ORDER.length);
  for (const part of CHARACTER_PART_ORDER) {
    const file = await png(characterPartPath(part));
    assert.equal(file.width, 402, part);
    assert.equal(file.height, 600, part);
    assert.ok(file.size > 1000, `${part} не должен быть пустым`);
  }
  // Детали перекрывают друг друга по вертикали — иначе на стыках были бы щели.
  const order = [...CHARACTER_PART_ORDER];
  assert.equal(order[0], 'torso');
  assert.equal(order[order.length - 1], 'head');
});

test('joints stay inside the 402×600 frame', () => {
  for (const [name, [x, y]] of Object.entries(CHARACTER_JOINTS)) {
    assert.ok(x > 0 && x < 402, name);
    assert.ok(y > 0 && y < 600, name);
  }
});

test('both suits are cut into body, legs and feet without gaps', async () => {
  assert.deepEqual([...SUIT_PART_ORDER], ['torso', 'legs', 'feet']);
  let covered = 0;
  for (const part of SUIT_PART_ORDER) {
    const [top, bottom] = SUIT_PART_BANDS[part];
    assert.ok(bottom > top, part);
    assert.equal(top, covered, `полосы костюма должны стыковаться без щелей: ${part}`);
    covered = bottom;
  }
  assert.equal(covered, 600);
  for (const suit of SUIT_IDS) {
    for (const part of SUIT_PART_ORDER) {
      const file = await png(suitPartPath(suit, part));
      assert.equal(file.width, 402, `${suit}_${part}`);
      assert.equal(file.height, 600, `${suit}_${part}`);
    }
  }
});
