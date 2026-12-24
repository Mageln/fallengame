import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { createInitialState } = await vite.ssrLoadModule('/src/game/initialState.ts');
const { gameReducer } = await vite.ssrLoadModule('/src/game/reducer.ts');
const { battleToFight, fightAnim } = await vite.ssrLoadModule('/src/components/FallenCanvas/fightAnimation.ts');

test('battle renderer receives the player strike and enemy counter timeline', () => {
  const state = gameReducer(createInitialState(), { type: 'START_BOSS', districtId: 'southgate' });
  assert.ok(state.battle, 'district battle starts');

  const anim = {
    ...fightAnim,
    playerAttackAt: 1000,
    bossHitAt: 1150,
    bossAttackAt: 1570,
    playerHitAt: 1800,
  };
  const fight = battleToFight(state.battle, anim);

  assert.equal(fight.playerAttackAt, 1000, 'player strike is drawn');
  assert.equal(fight.bossHitAt, 1150, 'boss impact is delayed');
  assert.equal(fight.bossAttackAt, 1570, 'enemy counter starts after the strike');
  assert.equal(fight.playerHitAt, 1800, 'player takes damage after the counter');
});
