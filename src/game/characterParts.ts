// Моделька персонажа собрана из отдельных деталей в общих координатах кадра 402×600.
// Порядок массива — снизу вверх: деталь рисуется поверх предыдущих.
// Большинство деталей вырезано из одного спрайта; левая кисть зеркалит исходную правую.
import { CLOTHING_PARTS, SUIT_PARTS } from './clothingParts';
import { clothingSlot } from './shopCatalog';
import { SUIT_IDS } from './clothingVisuals';

export const CHARACTER_FRAME_WIDTH = 402;
export const CHARACTER_FRAME_HEIGHT = 600;
export const SHOP_CAP_OVERLAY_BOUNDS = { x: 145, y: 23, width: 74 } as const;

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
  | 'hand_right'
  | 'head';

// Левая кисть зеркалит исходную правую. Правая кисть подключается к телу
// только без оружия; при экипировке CanvasCharacterLayers кладёт её поверх пропа.
type OutfitPart = Exclude<CharacterPart, 'hand_right'>;
export const CHARACTER_PART_ORDER: readonly OutfitPart[] = [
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

export type CharacterLayer = {
  part: CharacterPart;
  src: string;
  kind: 'body' | 'clothing';
  itemId?: string;
};

// Старые предметы остаются в сохранениях, но их плоский векторный арт не совпадает
// с рисованным персонажем. Для игрового образа используем единые детализированные
// комплекты разведчика и штурмовика; бонусы и названия предметов не меняются.
export const CLOTHING_ART_BASE: Readonly<Record<string, string>> = {
  // Военные PNG для слота головы содержат чужие лицо и шею. Используем вместо
  // них прозрачные детали только головного убора в координатах базового спрайта.
  mil_assault_head: 'shop_helmet',
  mil_scout_head: 'head_ranger',
  shop_jacket: 'mil_scout_body',
  body_traveler: 'mil_scout_body',
  body_inferno: 'mil_assault_body',
  body_toxic: 'mil_scout_body',
  shop_armor: 'mil_assault_body',
  shop_pants: 'mil_scout_legs',
  legs_traveler: 'mil_scout_legs',
  legs_raider: 'mil_assault_legs',
  legs_volt: 'mil_assault_legs',
  legs_cosmic: 'mil_scout_legs',
  shop_boots: 'mil_scout_feet',
  feet_traveler: 'mil_scout_feet',
  feet_guard: 'mil_assault_feet',
  feet_inferno: 'mil_assault_feet',
  feet_cosmic: 'mil_scout_feet',
};

// Каждая деталь одежды и костюма лежит отдельным файлом — рукав меняется вместе с рукой.
export const garmentPartPath = (itemId: string, part: CharacterPart | 'cuff'): string =>
  `/characters/parts/cloth_${CLOTHING_ART_BASE[itemId] ?? itemId}_${part}.png`;

export const bodyPartPath = (part: CharacterPart): string => `/characters/parts/${part}.png`;


export const bodyLayers = (includeRightHand = false): CharacterLayer[] => {
  const layers: CharacterLayer[] = CHARACTER_PART_ORDER.map(part => ({ part, src: bodyPartPath(part), kind: 'body' }));
  if (!includeRightHand) return layers;

  // Без оружия возвращаем исходный правый кулак; при экипировке он добавляется
  // отдельным слоем поверх выбранного предмета.
  const forearmIndex = layers.findIndex(layer => layer.part === 'forearm_right');
  layers.splice(forearmIndex + 1, 0, {
    part: 'hand_right', src: bodyPartPath('hand_right'), kind: 'body',
  });
  return layers;
};

// Одежда и костюмы используют те же имена деталей, что и тело, поэтому рукав
// и штанина двигаются вместе с конечностью. Порядок предметов фиксированный:
// штаны → обувь → броня/куртка → головной убор. Так низ не перекрывает нагрудник.
const SLOT_DRAW_ORDER: Readonly<Record<string, number>> = { legs: 0, feet: 1, body: 2, head: 3 };
export const clothingLayers = (equipmentIds: readonly string[]): CharacterLayer[] => {
  const suit = SUIT_IDS.find(id => equipmentIds.includes(id));
  const suitParts = suit ? SUIT_PARTS[suit] : undefined;
  if (suit && suitParts) {
    return CHARACTER_PART_ORDER
      .filter((part): part is OutfitPart => suitParts.includes(part))
      .map(part => ({ part, src: garmentPartPath(suit, part), kind: 'clothing', itemId: suit }));
  }

  const orderedItems = [...new Set(equipmentIds)]
    .filter(id => Boolean(CLOTHING_PARTS[id]))
    .sort((a, b) => (SLOT_DRAW_ORDER[clothingSlot(a) ?? 'body'] ?? 2)
      - (SLOT_DRAW_ORDER[clothingSlot(b) ?? 'body'] ?? 2));
  const layers: CharacterLayer[] = [];
  for (const id of orderedItems) {
    const artBase = CLOTHING_ART_BASE[id] ?? id;
    const itemParts = CLOTHING_PARTS[artBase] ?? CLOTHING_PARTS[id] ?? [];
    if (artBase === 'mil_scout_feet' || artBase === 'mil_assault_feet') {
      // Высокие берцы поднимаются на голень; цельный PNG закрывает зазор между
      // штаниной и обувью, который терялся при разрезании только по стопе.
      layers.push({ part: 'foot_left', src: `/characters/clothing/${artBase}.png`, kind: 'clothing', itemId: id });
      continue;
    }
    for (const part of CHARACTER_PART_ORDER) {
      if (itemParts.includes(part)) layers.push({ part, src: garmentPartPath(id, part), kind: 'clothing', itemId: id });
    }
  }
  return layers;
};

// Манжета: нижняя часть рукава поверх запястья и отдельной кисти. Она
// перекрывает стык рукава с рукой, а оружие остаётся самостоятельным слоем.
export const cuffLayers = (equipmentIds: readonly string[]): CharacterLayer[] => {
  const suit = SUIT_IDS.find(id => equipmentIds.includes(id));
  const layers: CharacterLayer[] = [];
  if (suit && SUIT_PARTS[suit]?.includes('cuff')) {
    layers.push({ part: 'forearm_right', src: garmentPartPath(suit, 'cuff'), kind: 'clothing', itemId: suit });
    return layers;
  }
  const bodyItem = equipmentIds.find(id => {
    const artBase = CLOTHING_ART_BASE[id] ?? id;
    return clothingSlot(id) === 'body' && (CLOTHING_PARTS[artBase] ?? CLOTHING_PARTS[id])?.includes('cuff');
  });
  if (bodyItem) {
    layers.push({ part: 'forearm_right', src: garmentPartPath(bodyItem, 'cuff'), kind: 'clothing', itemId: bodyItem });
  }
  return layers;
};

// Головной убор выводится самостоятельным прозрачным слоем. Кепка — обрезанный
// исходный PNG; остальные детали уже используют кадр 402×600.
export const headwearLayers = (equipmentIds: readonly string[]): CharacterLayer[] => {
  if (SUIT_IDS.some(id => equipmentIds.includes(id))) return [];

  const layers = clothingLayers(equipmentIds).filter(layer => layer.part === 'head');
  if (equipmentIds.includes('shop_cap')) {
    layers.push({
      part: 'head', src: '/characters/survivor-cap-v2.png', kind: 'clothing', itemId: 'shop_cap',
    });
  }
  return layers;
};

// Слои тела и одежды; DOM-компоненты добавляют оружие и манжету поверх.
export const characterLayers = (
  equipmentIds: readonly string[],
  includeRightHand = false
): CharacterLayer[] => [
  ...bodyLayers(includeRightHand),
  ...clothingLayers(equipmentIds),
];
