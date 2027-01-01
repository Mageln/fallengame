import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, exchange, recover, restore, perform, TICK_MS } from '../src/components/FallenCanvas/game.ts';

test('a distinct set pays once, repeats still cost energy', () => {
  let p = { ...initial(0), energy: 100 };
  for (const id of [1, 1, 2, 3, 4]) p = perform(p, id, 0).player;
  assert.deepEqual(p, { ...initial(0), authority: 1310, energy: 0, spicki: 57, bullets: 37, gold: 1 });
  assert.equal(perform(p, 4, 0).player, p);
});

test('level reward and resource checks', () => {
  const p = perform({ ...initial(0), authority: 1490 }, 1, 0).player;
  assert.equal(p.zhetons, 1);
  assert.equal(exchange(p, 'spicki').player, p);
  assert.equal(exchange(p, 'gold').player.gold, 3);
  assert.equal(exchange({ ...p, energy: 100 }, 'energy').player.spicki, p.spicki);
});

test('offline recovery preserves partial ticks and does not bank time at the cap', () => {
  const p = initial(0);
  assert.deepEqual(restore('invalid', 0), p);
  const resumed = restore(JSON.stringify(p), TICK_MS + 2000);
  assert.equal(recover(resumed, TICK_MS * 2).energy, 44);
  const full = recover(resumed, 600000);
  assert.equal(full.energy, 100);
  const spent = perform(full, 1, 603000).player;
  assert.equal(recover(spent, 607999).energy, 80);
});
