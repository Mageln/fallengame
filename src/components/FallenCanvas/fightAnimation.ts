import type { BattleState } from '../../game/types';
import type { BossFight } from './canvasTypes';

// === Анимации боя: вычисляются из изменений HP (модульное состояние) ===
// Выстрел игрока и ответ врага показываются по очереди:
// удар → попадание → пауза → контратака врага. Reducer считает весь раунд
// сразу, поэтому задержки и «отложенное» HP живут только в этом модуле.
export const PLAYER_STRIKE_MS = 380;
export const HIT_DELAY_MS = 150;
export const ENEMY_STRIKE_MS = 460;
export const ENEMY_COUNTER_DELAY_MS = 420;
export const HP_ANIM_MS = 320;

export const fightAnim = {
  key: '',
  bossHp: 0,
  playerHp: 0,
  // Показанное значение HP плавно догоняет реальное после момента попадания.
  shownBossHp: 0,
  shownPlayerHp: 0,
  prevBossHp: 0,
  prevPlayerHp: 0,
  bossHitAt: 0,
  playerHitAt: 0,
  // Начало замаха игрока и ответного рывка врага.
  playerAttackAt: 0,
  bossAttackAt: 0,
  missAt: 0,
  lastDamage: 0,
  crit: false,
  lastHit: null as BattleState['lastHit'],
  // Момент окончания боя в шкале performance.now(): reducer хранит endedAt как
  // Date.now(), а анимации живут на performance.now — смешивать их нельзя.
  endAtPerf: 0,
};

const syncShownHp = (now: number, prev: number, target: number, hitAt: number): number => {
  if (!hitAt || now < hitAt) return prev;
  const p = Math.min(1, (now - hitAt) / HP_ANIM_MS);
  return prev + (target - prev) * p;
};

export const trackFightHit = (battle: BattleState) => {
  const now = performance.now();
  const key = `${battle.bossId}:${battle.startedAt}`;
  if (fightAnim.key !== key) {
    fightAnim.key = key;
    fightAnim.bossHp = battle.bossHp;
    fightAnim.playerHp = battle.playerHp;
    fightAnim.shownBossHp = battle.bossHp;
    fightAnim.shownPlayerHp = battle.playerHp;
    fightAnim.prevBossHp = battle.bossHp;
    fightAnim.prevPlayerHp = battle.playerHp;
    fightAnim.bossHitAt = 0;
    fightAnim.playerHitAt = 0;
    fightAnim.playerAttackAt = 0;
    fightAnim.bossAttackAt = 0;
    fightAnim.missAt = 0;
    fightAnim.lastDamage = 0;
    fightAnim.crit = false;
    fightAnim.lastHit = battle.lastHit;
    fightAnim.endAtPerf = 0;
    return;
  }

  // Новый ход игрока: reducer создаёт новый lastHit — фиксируем крит/промах.
  // Одновременно запускаем замах персонажа, даже если удар промахнулся.
  let actionStarted = false;
  if (battle.lastHit && battle.lastHit !== fightAnim.lastHit) {
    fightAnim.crit = battle.lastHit.crit;
    fightAnim.lastHit = battle.lastHit;
    fightAnim.playerAttackAt = now;
    fightAnim.missAt = battle.lastHit.missed ? now + HIT_DELAY_MS : 0;
    actionStarted = true;
  }

  if (battle.bossHp < fightAnim.bossHp) {
    // Удар «долетает» до врага через мгновение после нажатия кнопки.
    fightAnim.bossHitAt = actionStarted ? now + HIT_DELAY_MS : now;
    fightAnim.prevBossHp = fightAnim.shownBossHp;
    fightAnim.lastDamage = fightAnim.bossHp - battle.bossHp;
  }

  if (battle.playerHp < fightAnim.playerHp) {
    // Враг отвечает только после того, как отыграл удар игрока.
    fightAnim.playerHitAt = actionStarted
      ? now + HIT_DELAY_MS + ENEMY_COUNTER_DELAY_MS + ENEMY_STRIKE_MS / 2
      : now + ENEMY_STRIKE_MS / 2;
    fightAnim.bossAttackAt = fightAnim.playerHitAt - ENEMY_STRIKE_MS / 2;
    fightAnim.prevPlayerHp = fightAnim.shownPlayerHp;
  }

  if (battle.outcome !== 'fighting' && fightAnim.endAtPerf === 0) {
    // Даём удару доиграть, прежде чем накрывать сцену итогами боя.
    fightAnim.endAtPerf = Math.max(now + 300, fightAnim.bossHitAt + 420);
  }

  fightAnim.shownBossHp = syncShownHp(now, fightAnim.prevBossHp, battle.bossHp, fightAnim.bossHitAt);
  fightAnim.shownPlayerHp = syncShownHp(now, fightAnim.prevPlayerHp, battle.playerHp, fightAnim.playerHitAt);
  fightAnim.bossHp = battle.bossHp;
  fightAnim.playerHp = battle.playerHp;
};

// Адаптер BattleState → BossFight для анимаций боя
export const battleToFight = (battle: BattleState, anim: typeof fightAnim, res?: { medkits: number; grenades: number }): BossFight => ({
  bossId: battle.bossId,
  bossName: battle.bossName,
  bossColor: '#aa3333',
  // Полосы показывают «догоняющее» HP: урон появляется после анимации удара.
  bossHp: anim.shownBossHp,
  bossMaxHp: battle.bossMaxHp,
  playerHp: anim.shownPlayerHp,
  playerMaxHp: battle.playerMaxHp,
  startedAt: battle.startedAt,
  bossHitAt: anim.bossHitAt ?? 0,
  playerHitAt: anim.playerHitAt ?? 0,
  playerAttackAt: anim.playerAttackAt ?? 0,
  bossAttackAt: anim.bossAttackAt ?? 0,
  missAt: anim.missAt ?? 0,
  lastDamage: anim.lastDamage,
  crit: anim.crit,
  outcome: battle.outcome,
  // Шкала performance.now() — иначе анимация панели победы никогда не стартует
  endedAt: anim.endAtPerf > 0 ? anim.endAtPerf : undefined,
  reward: battle.reward ? { gold: battle.reward.gold, bullets: battle.reward.bullets, room: battle.reward.room } : undefined,
  turn: battle.turn,
  turnLimit: battle.turnLimit,
  cooldowns: battle.cooldowns,
  stunTurns: battle.statuses.stunTurns,
  poisonTurns: battle.statuses.poisonTurns,
  poisonDamage: battle.statuses.poisonDamage,
  weakPointTurns: battle.weakPointTurns,
  medkits: res?.medkits ?? 0,
  grenades: res?.grenades ?? 0,
  lastHit: battle.lastHit,
});
