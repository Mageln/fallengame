import { PLAYER_STRIKE_MS } from './fightAnimation';
import { getVisibleBounds } from './iconBounds';
import type { Position } from './types';

// Герой стоит в левом нижнем углу сцены, перед боссом: так его рывок
// к цели читается на любом размере экрана.
export const getFightPlayerBounds = (width: number, height: number, aspect = 402 / 600): Position => {
  const s = Math.max(0.8, Math.min(1.3, Math.min(width, height) / 700));
  const pad = Math.round(16 * s);
  const bottom = Math.max(0, height - pad - (3 * 44 + 2 * 10 + 20 + 24) * s);
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 402 / 600;
  const h = Math.max(0, Math.min(height * 0.44, bottom * 0.62, (width * 0.5) / ratio));
  const w = h * ratio;
  return { x: Math.max(4 * s, width * 0.04), y: bottom - h, width: w, height: h };
};

const strikeLunge = (progress: number): number => {
  if (progress <= 0 || progress >= 1) return 0;
  if (progress < 0.24) return -0.28 * (progress / 0.24);
  if (progress < 0.56) {
    const k = (progress - 0.24) / 0.32;
    return -0.28 + 1.28 * (1 - Math.pow(1 - k, 2));
  }
  const k = (progress - 0.56) / 0.44;
  return 1 - k * k;
};

const animationProgress = (start: number, duration: number, now: number): number => {
  if (!start || now < start) return -1;
  return Math.min(1, (now - start) / duration);
};

export interface FightPlayerPose {
  bounds: Position;
  position: Position;
  originX: number;
  originY: number;
  groundY: number;
  dx: number;
  dy: number;
  lunge: number;
  rotation: number;
  hurt: number;
  hurtShake: number;
  hurtActive: boolean;
}

/**
 * Shared per-frame pose for the canvas body and its DOM clothing/weapon layers.
 * Keeping the adjusted rectangle, pivot, and rotation together prevents the
 * transparent sprites from drifting away during an attack or hit reaction.
 */
export const getFightPlayerPose = (
  width: number,
  height: number,
  image: HTMLImageElement | null | undefined,
  now: number,
  attackAt: number,
  hitAt: number
): FightPlayerPose => {
  const visible = image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0
    ? getVisibleBounds(image)
    : null;
  const bounds = getFightPlayerBounds(width, height, visible ? visible.w / visible.h : undefined);

  const strike = animationProgress(attackAt, PLAYER_STRIKE_MS, now);
  const lunge = strike >= 0 && strike <= 1 ? strikeLunge(strike) : 0;
  const dx = lunge * Math.min(width * 0.3, 150);
  const dy = -Math.max(0, lunge) * 10 * Math.max(0.8, Math.min(1.3, Math.min(width, height) / 700));

  const hurt = animationProgress(hitAt, 360, now);
  const hurtShake = hurt >= 0 && hurt < 1
    ? Math.sin(hurt * Math.PI * 5) * (1 - hurt) * 11 * Math.max(0.8, Math.min(1.3, Math.min(width, height) / 700))
    : 0;
  const originX = bounds.x + bounds.width / 2 + dx + hurtShake;
  const groundY = bounds.y + bounds.height;
  const originY = groundY + dy;
  const position = {
    x: bounds.x + dx + hurtShake,
    y: bounds.y + dy,
    width: bounds.width,
    height: bounds.height,
  };

  return {
    bounds,
    position,
    originX,
    originY,
    groundY,
    dx,
    dy,
    lunge,
    rotation: lunge * 0.07,
    hurt,
    hurtShake,
    hurtActive: hurt >= 0 && hurt < 1,
  };
};
