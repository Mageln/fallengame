import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { getBossFightAnimationEvents } = await vite.ssrLoadModule('/src/panels/bossFightAnimation.ts');

const snapshot = { bossId: 'zombie', startedAt: 100, bossHp: 100, playerHp: 100, lastCounterAt: 100 };
const noAnimation = { playerAttack: false, bossHit: false, bossAttack: false, playerHit: false };

test('does not play a hit animation when a boss fight first appears or changes', () => {
  assert.deepEqual(getBossFightAnimationEvents(null, snapshot), noAnimation);
  assert.deepEqual(getBossFightAnimationEvents(snapshot, { ...snapshot, startedAt: 101, bossHp: 90 }), noAnimation);
  assert.deepEqual(getBossFightAnimationEvents(snapshot, { ...snapshot, bossId: 'zombie_brute', bossHp: 90 }), noAnimation);
});

test('a player hit starts the strike and boss recoil animations', () => {
  assert.deepEqual(getBossFightAnimationEvents(snapshot, { ...snapshot, bossHp: 87 }), {
    playerAttack: true,
    bossHit: true,
    bossAttack: false,
    playerHit: false,
  });
});

test('a boss counter starts the boss attack and player hit animations', () => {
  assert.deepEqual(getBossFightAnimationEvents(snapshot, {
    ...snapshot,
    playerHp: 91,
    lastCounterAt: snapshot.lastCounterAt + 8_000,
  }), {
    playerAttack: false,
    bossHit: false,
    bossAttack: true,
    playerHit: true,
  });
});

test('a blocked boss counter animates the attack without showing player damage', () => {
  assert.deepEqual(getBossFightAnimationEvents(snapshot, {
    ...snapshot,
    lastCounterAt: snapshot.lastCounterAt + 8_000,
  }), {
    playerAttack: false,
    bossHit: false,
    bossAttack: true,
    playerHit: false,
  });
});

test('non-damage state changes do not replay hit animations', () => {
  assert.deepEqual(getBossFightAnimationEvents(snapshot, { ...snapshot, playerHp: 105 }), noAnimation);
});
