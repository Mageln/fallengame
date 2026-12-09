// Сборка деталей в одно полотно в натуральном размере кадра (402×600).
// Если рисовать каждую деталь отдельно сразу в экранном масштабе, на стыках
// остаётся полупрозрачная кромка — видно тонкие линии между частями тела.
// Поэтому сначала склеиваем детали пиксель в пиксель, а потом масштабируем целиком.

export interface PartImage {
  image: HTMLImageElement;
  part: string;
}

export const PART_FRAME_WIDTH = 402;
export const PART_FRAME_HEIGHT = 600;

const cache = new WeakMap<readonly PartImage[], Map<string, HTMLCanvasElement>>();

export const canCompositeParts = (): boolean =>
  typeof document !== 'undefined' && typeof document.createElement === 'function';

const usable = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
  Boolean(image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);

// Кисть с оружием рисуется поверх оружия, поэтому в общий слой она не входит.
export const isWeaponHand = (layer: PartImage): boolean => layer.part === 'hand_right';

export const compositeParts = (layers: readonly PartImage[], filter?: (layer: PartImage) => boolean): HTMLCanvasElement | null => {
  if (!canCompositeParts()) return null;
  const selected = filter ? layers.filter(filter) : layers;
  if (!selected.length || !selected.every(layer => usable(layer.image))) return null;

  const key = selected.map(layer => layer.part).join('|');
  let byKey = cache.get(layers);
  if (!byKey) { byKey = new Map(); cache.set(layers, byKey); }
  const cached = byKey.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = PART_FRAME_WIDTH;
  canvas.height = PART_FRAME_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (const layer of selected) {
    ctx.drawImage(layer.image, 0, 0, PART_FRAME_WIDTH, PART_FRAME_HEIGHT);
  }
  byKey.set(key, canvas);
  return canvas;
};
