import { compositeParts } from '../partComposite';
import type { PartImage } from '../partComposite';
export type { PartImage };
import type { Position } from './types';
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

// Full-frame placement shared by the body and its DOM equipment overlays.
export const getHeldWeaponPosition = (position: Position, visible: IconBounds, imageWidth: number, imageHeight: number): Position => ({
  x: position.x - visible.x / visible.w * position.width,
  y: position.y - visible.y / visible.h * position.height,
  width: imageWidth / visible.w * position.width,
  height: imageHeight / visible.h * position.height,
});

// Bounds of the visible body in the 402×600 source frame.
export const FALLBACK_CHARACTER_BOUNDS = { x: 70, y: 22, w: 222, h: 578 };

const isUsableImage = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
  Boolean(image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);

export const getCharacterVisibleBounds = (image: HTMLImageElement | null | undefined): IconBounds =>
  isUsableImage(image) ? getVisibleBounds(image) : FALLBACK_CHARACTER_BOUNDS;

/**
 * Canvas draws only the character's base body. Clothing, effects, cap, held
 * weapon (including its hand), and cuff are rendered by CanvasCharacterLayers.
 */
export const drawCharacter = (
  ctx: CanvasRenderingContext2D,
  position: Position,
  characterImage: HTMLImageElement | null,
  appearanceColor = '#d4a574',
  bodyPartLayers: PartImage[] = [],
  breath = 0
) => {
  const breathing = Number.isFinite(breath) && breath !== 0;
  if (breathing) {
    const anchorX = position.x + position.width / 2;
    const anchorY = position.y + position.height;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(1 + breath * 0.004, 1 + breath * 0.009);
    ctx.translate(-anchorX, -anchorY);
  }

  const visible = getCharacterVisibleBounds(characterImage);
  const isBodyPart = (layer: PartImage) => layer.kind !== 'clothing';
  const bodyLayers = bodyPartLayers.filter(isBodyPart);
  const bodyPartsReady = bodyLayers.length > 0 && bodyLayers.every(layer => isUsableImage(layer.image));

  if (bodyPartsReady) {
    const frame = getHeldWeaponPosition(position, visible, 402, 600);
    const bodyComposite = compositeParts(bodyPartLayers, isBodyPart);
    if (bodyComposite) {
      ctx.drawImage(bodyComposite, frame.x, frame.y, frame.width, frame.height);
    } else {
      for (const layer of bodyLayers) {
        ctx.drawImage(layer.image, frame.x, frame.y, frame.width, frame.height);
      }
    }
  } else if (isUsableImage(characterImage)) {
    ctx.drawImage(
      characterImage,
      visible.x, visible.y, visible.w, visible.h,
      position.x,
      position.y,
      position.width,
      position.height
    );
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
  }

  if (breathing) ctx.restore();
};
