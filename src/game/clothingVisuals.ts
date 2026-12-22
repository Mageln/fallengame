import { SHOP_CLOTHING } from './shopCatalog';
import type { ClothingEffect } from './shopCatalog';

// Transparent layers share the 402×600 coordinates of pers1.png.
// The original cap uses its existing cropped sprite instead.
const layerOrder = { legs: 0, feet: 1, body: 2, head: 3 } as const;

// Для шлемов используем вырезанные из оригинальных магазинных PNG оверлеи:
// исходное лицо не перекрывается лицом с карточки предмета.
const HEADWEAR_OVERLAY_PATHS: Readonly<Record<string, string>> = {
  shop_helmet: '/characters/parts/cloth_mil_assault_head_head.png',
  mil_assault_head: '/characters/parts/cloth_mil_assault_head_head.png',
  head_ranger: '/characters/parts/cloth_mil_scout_head_head.png',
  mil_scout_head: '/characters/parts/cloth_mil_scout_head_head.png',
};

// Цельные костюмы: один предмет скрывает обычную одежду и состоит из двух слоёв —
// самого костюма и файла с анимированным свечением.
export const SUIT_IDS = ['suit_fire', 'suit_oni'] as const;
const SUIT_LINES: Record<string, string> = { suit_fire: 'suit_fire_lines', suit_oni: 'suit_oni_lines' };
export const hasEquippedSuit = (ids: readonly string[]): boolean => SUIT_IDS.some(suit => ids.includes(suit));
const equippedSuit = (ids: readonly string[]): string | undefined => SUIT_IDS.find(suit => ids.includes(suit));
// Слой с анимированным свечением надетого костюма (рисуется в DOM поверх канваса).
export const equippedSuitLinesId = (ids: readonly string[]): string | undefined => {
  const suit = equippedSuit(ids);
  return suit ? SUIT_LINES[suit] : undefined;
};
export const equippedClothingVisuals = (ids: readonly string[]): string[] => {
  const suit = equippedSuit(ids);
  if (suit) {
    const lines = SUIT_LINES[suit];
    return lines ? [suit, lines] : [suit];
  }
  return SHOP_CLOTHING.filter(entry => entry.item.id !== 'shop_cap' && ids.includes(entry.item.id))
    .sort((a, b) => layerOrder[a.slot] - layerOrder[b.slot]).map(entry => entry.item.id);
};
export const clothingVisualPath = (id: string): string => {
  const suit = SUIT_IDS.find(suitId => suitId === id);
  if (suit) return `/characters/clothing/${id}.png`;
  const lines = Object.values(SUIT_LINES).find(linesId => linesId === id);
  if (lines) return `/characters/clothing/${id}.webp`;
  const headwearOverlay = HEADWEAR_OVERLAY_PATHS[id];
  if (headwearOverlay) return headwearOverlay;
  return `/characters/clothing/${id}.${id.startsWith('mil_') ? 'png' : 'svg'}`;
};
export const clothingEffect = (id: string): ClothingEffect | undefined => SHOP_CLOTHING.find(entry => entry.item.id === id)?.effect;
export const isSuit = (id: string): boolean => SUIT_IDS.some(suit => suit === id);
export const isSuitLines = (id: string): boolean => Object.values(SUIT_LINES).some(lines => lines === id);
export const EFFECT_COLORS: Record<ClothingEffect, string> = { fire: '#ff6423', electric: '#4cdfff', toxic: '#a1ff42', cosmic: '#d88fff' };
