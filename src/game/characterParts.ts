// Моделька персонажа разрезана на отдельные детали в общих координатах кадра 402×600.
// Порядок массива — снизу вверх: деталь рисуется поверх предыдущих.
// Слои вырезаны из одного спрайта, поэтому сборка всех деталей даёт исходную картинку
// (это проверяет tests/character-parts.test.mjs).

export type CharacterPart =
  | 'torso'
  | 'thigh_left'
  | 'thigh_right'
  | 'shin_left'
  | 'shin_right'
  | 'foot_left'
  | 'foot_right'
  | 'upper_arm_left'
  | 'forearm_hand_left'
  | 'upper_arm_right'
  | 'head';

export const CHARACTER_PART_ORDER: readonly CharacterPart[] = [
  'torso',
  'thigh_left',
  'thigh_right',
  'shin_left',
  'shin_right',
  'foot_left',
  'foot_right',
  'upper_arm_left',
  'forearm_hand_left',
  'upper_arm_right',
  'head',
];

// Суставы в координатах 402×600 — к ним крепятся детали при анимации.
export const CHARACTER_JOINTS: Record<string, readonly [number, number]> = {
  neck: [181, 112],
  shoulder_left: [186, 175],
  elbow_left: [184, 252],
  wrist_left: [180, 322],
  shoulder_right: [200, 175],
  stump_right: [277, 310],
  hip_left: [146, 340],
  knee_left: [139, 452],
  ankle_left: [112, 560],
  hip_right: [212, 340],
  knee_right: [208, 452],
  ankle_right: [252, 560],
};

// Костюм — цельный арт поверх тела, поэтому делится не по суставам,
// а по границам одежды: верх, штаны, обувь.
export type SuitPart = 'torso' | 'legs' | 'feet';

export const SUIT_PART_BANDS: Record<SuitPart, readonly [number, number]> = {
  torso: [0, 345],
  legs: [345, 566],
  feet: [566, 600],
};

export const SUIT_PART_ORDER: readonly SuitPart[] = ['torso', 'legs', 'feet'];

export const characterPartPath = (part: CharacterPart): string => `/characters/parts/${part}.png`;

export const suitPartPath = (suitId: string, part: SuitPart): string => `/characters/parts/${suitId}_${part}.png`;
