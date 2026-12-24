export interface BossFightAnimationSnapshot {
  bossId: string;
  startedAt: number;
  bossHp: number;
  playerHp: number;
  lastCounterAt: number;
}

export interface BossFightAnimationEvents {
  playerAttack: boolean;
  bossHit: boolean;
  bossAttack: boolean;
  playerHit: boolean;
}

const NO_ANIMATION: BossFightAnimationEvents = {
  playerAttack: false,
  bossHit: false,
  bossAttack: false,
  playerHit: false,
};

/**
 * The canvas fight animation is not used by the React boss panel. Detect the
 * same gameplay events from state changes so the two boss sprites can animate
 * when either side lands a hit.
 */
export const getBossFightAnimationEvents = (
  previous: BossFightAnimationSnapshot | null,
  current: BossFightAnimationSnapshot,
): BossFightAnimationEvents => {
  if (!previous || previous.bossId !== current.bossId || previous.startedAt !== current.startedAt) return NO_ANIMATION;

  const bossHit = current.bossHp < previous.bossHp;
  const bossAttack = current.lastCounterAt > previous.lastCounterAt;
  const playerHit = current.playerHp < previous.playerHp;

  return {
    playerAttack: bossHit,
    bossHit,
    bossAttack,
    playerHit,
  };
};
