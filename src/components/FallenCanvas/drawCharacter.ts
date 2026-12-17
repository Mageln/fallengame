import { clothingEffect, isSuit, isSuitLines, EFFECT_COLORS } from '../../game/clothingVisuals';
import { compositeParts } from '../partComposite';
import type { PartImage } from '../partComposite';
export type { PartImage };
import { Position } from './types';
import { getVisibleBounds, type IconBounds } from './iconBounds';

// Центрируем видимую фигуру и ставим её над нижней панелью на любом экране.
export const getCharacterPosition = (width: number, height: number, aspect = 402 / 600): Position => {
  const w = Number.isFinite(width) ? Math.max(0, width) : 0;
  const h = Number.isFinite(height) ? Math.max(0, height) : 0;
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 402 / 600;
  const top = Math.min(65, h * 0.15);
  const bottom = h - Math.min(86, h * 0.2);
  const characterHeight = Math.min(540, Math.max(0, bottom - top) * 0.9, (w * 0.65) / ratio);
  const characterWidth = characterHeight * ratio;
  return { x: (w - characterWidth) / 2, y: bottom - characterHeight, width: characterWidth, height: characterHeight };
};

// Координаты кепки заданы в пропорциях оригинального pers1.png (402×600).
// Преобразуем их через те же видимые границы, что и при отрисовке персонажа.
export const getCapPosition = (position: Position, visible: IconBounds, imageWidth: number, imageHeight: number, capWidth: number, capHeight: number): Position => ({
  x: position.x + (imageWidth * (145 / 402) - visible.x) / visible.w * position.width,
  y: position.y + (imageHeight * (23 / 600) - visible.y) / visible.h * position.height,
  width: imageWidth * (74 / 402) / visible.w * position.width,
  height: imageWidth * (74 / 402) * capHeight / capWidth / visible.h * position.height,
});

// Full sprite placement also keeps parts that extend past the body's opaque bounds.
export const getHeldWeaponPosition = (position: Position, visible: IconBounds, imageWidth: number, imageHeight: number): Position => ({
  x: position.x - visible.x / visible.w * position.width,
  y: position.y - visible.y / visible.h * position.height,
  width: imageWidth / visible.w * position.width,
  height: imageHeight / visible.h * position.height,
});

// Детали персонажа: каждая картинка — отдельная часть тела в координатах 402×600.
// Слои рисуются по порядку, поэтому рукав и перчатка ложатся поверх руки,
// а кисть с оружием — поверх оружия.
// Границы силуэта персонажа в кадре 402×600 — используются, когда спрайт ещё не загружен.
export const FALLBACK_CHARACTER_BOUNDS = { x: 70, y: 22, w: 222, h: 578 };

const isUsableImage = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
  Boolean(image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);

export const getCharacterVisibleBounds = (image: HTMLImageElement | null | undefined): IconBounds =>
  isUsableImage(image) ? getVisibleBounds(image) : FALLBACK_CHARACTER_BOUNDS;

const drawWithClothingEffect = (ctx: CanvasRenderingContext2D, itemId: string, draw: () => void) => {
  const effect = clothingEffect(itemId);
  if (!effect) { draw(); return; }
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const pulse = reduced ? 0.35 : (Math.sin(performance.now() / 270) + 1) / 2;
  ctx.save();
  ctx.shadowBlur = 5 + pulse * 16;
  ctx.shadowColor = EFFECT_COLORS[effect];
  draw();
  ctx.restore();
};

export const drawCharacter = (
  ctx: CanvasRenderingContext2D,
  position: Position,
  characterImage: HTMLImageElement | null,
  appearanceColor = '#d4a574',
  capImage: HTMLImageElement | null = null,
  clothingImages: HTMLImageElement[] = [],
  heldWeaponImage: HTMLImageElement | null = null,
  partLayers: PartImage[] = [],
  cuffLayers: PartImage[] = [],
  // Дыхание: -1..1, 0 — обычная статичная поза. Тело слегка поднимается и расширяется от ступней.
  breath = 0
) => {
  const usable = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
    Boolean(image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
  const breathing = Number.isFinite(breath) && breath !== 0;
  if (breathing) {
    const anchorX = position.x + position.width / 2;
    const anchorY = position.y + position.height;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(1 + breath * 0.004, 1 + breath * 0.009);
    ctx.translate(-anchorX, -anchorY);
  }
  // Детали и оружие лежат в полном кадре 402×600, а position описывает только
  // видимый силуэт персонажа. Пересчитываем прямоугольник как для обычного спрайта,
  // иначе фигура втискивается в узкие границы силуэта и выглядит сжатой.
  const visible = getCharacterVisibleBounds(characterImage);
  const fullFrame = () => getHeldWeaponPosition(position, visible, 402, 600);
  if (partLayers.length && partLayers.every(layer => usable(layer.image))) {
    const frame = fullFrame();
    // Сначала базовое тело, затем отдельные комплекты одежды: так предметы
    // сохраняют порядок слоёв, а эффекты подсвечивают только нужную вещь.
    const isBody = (layer: PartImage) => layer.kind !== 'clothing';
    const bodyComposite = compositeParts(partLayers, isBody);
    if (bodyComposite) {
      ctx.drawImage(bodyComposite, frame.x, frame.y, frame.width, frame.height);
    } else {
      for (const layer of partLayers.filter(isBody)) {
        ctx.drawImage(layer.image, frame.x, frame.y, frame.width, frame.height);
      }
    }

    const clothingIds = [...new Set(partLayers
      .filter(layer => layer.kind === 'clothing')
      .map(layer => layer.itemId ?? '__clothing__'))];
    for (const itemId of clothingIds) {
      const belongsToItem = (layer: PartImage) =>
        layer.kind === 'clothing' && (layer.itemId ?? '__clothing__') === itemId;
      const pieces = partLayers.filter(belongsToItem);
      const garment = compositeParts(partLayers, belongsToItem);
      drawWithClothingEffect(ctx, itemId === '__clothing__' ? '' : itemId, () => {
        if (garment) {
          ctx.drawImage(garment, frame.x, frame.y, frame.width, frame.height);
        } else {
          for (const layer of pieces) ctx.drawImage(layer.image, frame.x, frame.y, frame.width, frame.height);
        }
      });
    }

    if (usable(heldWeaponImage)) {
      ctx.drawImage(heldWeaponImage, frame.x, frame.y, frame.width, frame.height);
    }
    if (cuffLayers.length) {
      const cuff = compositeParts(cuffLayers);
      const cuffItemId = cuffLayers[0].itemId ?? '';
      drawWithClothingEffect(ctx, cuffItemId, () => {
        if (cuff) ctx.drawImage(cuff, frame.x, frame.y, frame.width, frame.height);
        else for (const layer of cuffLayers) ctx.drawImage(layer.image, frame.x, frame.y, frame.width, frame.height);
      });
    }
    if (usable(capImage)) {
      const capPosition = getCapPosition(position, visible, 402, 600, capImage.naturalWidth, capImage.naturalHeight);
      ctx.drawImage(capImage, capPosition.x, capPosition.y, capPosition.width, capPosition.height);
    }
    if (breathing) ctx.restore();
    return;
  }
  if (characterImage && characterImage.complete && characterImage.naturalWidth > 0 && characterImage.naturalHeight > 0) {
    ctx.drawImage(
      characterImage,
      visible.x, visible.y, visible.w, visible.h,
      position.x,
      position.y,
      position.width,
      position.height
    );
    for (const layer of clothingImages) {
      const layerId = layer.dataset?.clothingId ?? '';
      // Мигающие линии костюма анимируются самим файлом в DOM-слое поверх канваса.
      if (isSuitLines(layerId)) continue;
      if (layer.complete && layer.naturalWidth > 0 && layer.naturalHeight > 0) {
        const effect = clothingEffect(layerId);
        // Цельный костюм рисуется в полных координатах кадра 402×600 и потому
        // масштабируется как спрайт вместе с оружием, а не по видимым границам тела.
        const fullSuit = isSuit(layerId);
        const suitPosition = fullSuit ? getHeldWeaponPosition(position, visible, characterImage.naturalWidth, characterImage.naturalHeight) : null;
        const drawLayer = () => suitPosition ? ctx.drawImage(layer, suitPosition.x, suitPosition.y, suitPosition.width, suitPosition.height) : ctx.drawImage(layer, visible.x, visible.y, visible.w, visible.h, position.x, position.y, position.width, position.height);
        if (effect) {
          const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          const pulse = reduced ? 0.35 : (Math.sin(performance.now() / 270) + 1) / 2;
          ctx.save();
          ctx.shadowBlur = 5 + pulse * 16;
          ctx.shadowColor = EFFECT_COLORS[effect];
          drawLayer();
          ctx.restore();
        } else {
          drawLayer();
        }
      }
    }
    // Draw full sprite, not just the body's alpha bounds: the weapon extends beyond the hand.
    if (heldWeaponImage?.complete && heldWeaponImage.naturalWidth > 0 && heldWeaponImage.naturalHeight > 0) {
      const weaponPosition = getHeldWeaponPosition(position, visible, characterImage.naturalWidth, characterImage.naturalHeight);
      ctx.drawImage(heldWeaponImage, weaponPosition.x, weaponPosition.y, weaponPosition.width, weaponPosition.height);
    }
    if (capImage?.complete && capImage.naturalWidth > 0 && capImage.naturalHeight > 0) {
      const cap = getCapPosition(position, visible, characterImage.naturalWidth, characterImage.naturalHeight, capImage.naturalWidth, capImage.naturalHeight);
      ctx.drawImage(capImage, cap.x, cap.y, cap.width, cap.height);
    }
  } else {
    // Запасной силуэт занимает тот же прямоугольник, что и спрайт.
    ctx.save();
    ctx.translate(position.x, position.y);
    ctx.scale(position.width / 100, position.height / 160);
    ctx.fillStyle = appearanceColor;
    ctx.beginPath();
    ctx.arc(50, 20, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(25, 38, 50, 70);
    ctx.fillRect(25, 108, 20, 52);
    ctx.fillRect(55, 108, 20, 52);
    ctx.restore();
    if (capImage?.complete && capImage.naturalWidth > 0 && capImage.naturalHeight > 0) {
      ctx.drawImage(capImage, position.x + position.width * 0.32, position.y, position.width * 0.36, position.width * 0.36 * capImage.naturalHeight / capImage.naturalWidth);
    }
  }
  if (breathing) ctx.restore();
};
