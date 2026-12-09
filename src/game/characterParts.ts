// Моделька персонажа собрана из отдельных деталей в общих координатах кадра 402×600.
// Порядок массива — снизу вверх: деталь рисуется поверх предыдущих.
// Детали вырезаны из одного спрайта, поэтому сборка даёт исходную картинку
// (это проверяет tests/character-parts.test.mjs).
import { CLOTHING_PARTS, SUIT_PARTS } from './clothingParts';
import { SUIT_IDS } from './clothingVisuals';

export type CharacterPart =
  | 'torso'
  | 'thigh_left'
  | 'thigh_right'
  | 'shin_left'
  | 'shin_right'
  | 'foot_left'
  | 'foot_right'
  | 'upper_arm_left'
  | 'forearm_left'
  | 'hand_left'
  | 'upper_arm_right'
  | 'forearm_right'
  | 'head';

// Правая кисть не деталь тела: она нарисована в файле оружия вместе с хватом,
// поэтому оружие кладётся на персонажа цельным слоем.
export const CHARACTER_PART_ORDER: readonly CharacterPart[] = [
  'torso',
  'thigh_left',
  'thigh_right',
  'shin_left',
  'shin_right',
  'foot_left',
  'foot_right',
  'upper_arm_left',
  'forearm_left',
  'hand_left',
  'upper_arm_right',
  'forearm_right',
  'head',
];

// Суставы в координатах 402×600 — к ним крепятся детали при анимации.
export const CHARACTER_JOINTS: Record<string, readonly [number, number]> = {
  neck: [181, 112],
  shoulder_left: [186, 175],
  elbow_left: [184, 252],
  wrist_left: [180, 302],
  shoulder_right: [200, 175],
  elbow_right: [262, 268],
  wrist_right: [258, 330],
  hip_left: [146, 340],
  knee_left: [139, 452],
  ankle_left: [112, 560],
  hip_right: [212, 340],
  knee_right: [208, 452],
  ankle_right: [252, 560],
};

// Полосы костюма: цельный арт режется по границам одежды, а не по суставам.
export const SUIT_PART_BANDS: Record<'torso' | 'legs' | 'feet', readonly [number, number]> = {
  torso: [0, 345],
  legs: [345, 566],
  feet: [566, 600],
};

export type CharacterLayer = { part: CharacterPart; src: string; kind: 'body' | 'clothing' };

// Каждая деталь одежды и костюма лежит отдельным файлом — рукав меняется вместе с рукой.
export const garmentPartPath = (itemId: string, part: CharacterPart | 'cuff'): string =>
  `/characters/parts/cloth_${itemId}_${part}.png`;

export const bodyPartPath = (part: CharacterPart): string => `/characters/parts/${part}.png`;


export const bodyLayers = (): CharacterLayer[] =>
  CHARACTER_PART_ORDER.map(part => ({ part, src: bodyPartPath(part), kind: 'body' as const }));

// Одежда и костюмы используют те же имена деталей, что и тело, поэтому рукав
// и перчатка двигаются вместе с рукой.
export const clothingLayers = (equipmentIds: readonly string[]): CharacterLayer[] => {
  const suit = SUIT_IDS.find(id => equipmentIds.includes(id));
  const suitParts = suit ? SUIT_PARTS[suit] : undefined;
  const layers: CharacterLayer[] = [];
  for (const part of CHARACTER_PART_ORDER) {
    if (suit && suitParts) {
      if (suitParts.includes(part)) layers.push({ part, src: garmentPartPath(suit, part), kind: 'clothing' });
      continue;
    }
    if (part === 'head' || part === 'torso' || part.startsWith('thigh') || part.startsWith('shin')
      || part.startsWith('foot') || part.startsWith('upper_arm') || part.startsWith('forearm') || part.startsWith('hand')) {
      for (const id of equipmentIds) {
        if (CLOTHING_PARTS[id]?.includes(part)) layers.push({ part, src: garmentPartPath(id, part), kind: 'clothing' });
      }
    }
  }
  return layers;
};

// Манжета: нижняя часть рукава поверх запястья. Кисть в файле оружия обрезана
// ровной линией и торчит над рукавом, поэтому рукав ложится поверх оружия —
// так рука выглядит цельной на любом стволе.
export const cuffLayers = (equipmentIds: readonly string[]): CharacterLayer[] => {
  const suit = SUIT_IDS.find(id => equipmentIds.includes(id));
  const layers: CharacterLayer[] = [];
  if (suit && SUIT_PARTS[suit]?.includes('cuff')) {
    layers.push({ part: 'forearm_right', src: garmentPartPath(suit, 'cuff'), kind: 'clothing' });
    return layers;
  }
  for (const id of equipmentIds) {
    if (CLOTHING_PARTS[id]?.includes('cuff')) {
      layers.push({ part: 'forearm_right', src: garmentPartPath(id, 'cuff'), kind: 'clothing' });
    }
  }
  return layers;
};

// Полный порядок отрисовки: тело, одежда, оружие, затем манжета.
export const characterLayers = (equipmentIds: readonly string[]): CharacterLayer[] => [
  ...bodyLayers(),
  ...clothingLayers(equipmentIds),
];
