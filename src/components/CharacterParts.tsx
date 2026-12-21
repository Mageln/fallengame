import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  bodyLayers,
  CHARACTER_FRAME_HEIGHT,
  CHARACTER_FRAME_WIDTH,
  clothingLayers,
  cuffLayers,
  headwearLayers,
  SHOP_CAP_OVERLAY_BOUNDS,
} from '../game/characterParts';
import { heldWeaponPath } from '../game/heldWeapon';
import { compositeParts } from './partComposite';
import type { PartImage } from './partComposite';
import './ClothingLayers.scss';

// Портрет собирается из деталей тела и одежды. Без оружия в композит
// возвращается исходная правая кисть; с оружием кисть рисует HeldWeapon.
// Головной убор всегда остаётся отдельным прозрачным слоем поверх головы.
// Детали склеиваются в одно полотно в натуральном размере кадра: если показывать
// каждую картинку отдельным слоем, на стыках просвечивают тонкие линии.
const loadImage = (src: string): Promise<PartImage | null> => new Promise(resolve => {
  const image = new Image();
  image.onload = () => resolve({ image, part: src });
  image.onerror = () => resolve(null);
  image.src = src;
});

const useComposite = (sources: readonly string[]): string | null => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    Promise.all(sources.map(loadImage)).then(loaded => {
      if (cancelled) return;
      const parts = loaded.filter((part): part is PartImage => part !== null);
      if (parts.length !== sources.length) return; // пусть панель покажет цельный спрайт
      const canvas = compositeParts(parts);
      setUrl(canvas ? canvas.toDataURL() : null);
    });
    return () => { cancelled = true; };
  }, [sources.join(',')]);
  return url;
};

const CAP_OVERLAY_STYLE: CSSProperties = {
  position: 'absolute',
  left: `${SHOP_CAP_OVERLAY_BOUNDS.x / CHARACTER_FRAME_WIDTH * 100}%`,
  top: `${SHOP_CAP_OVERLAY_BOUNDS.y / CHARACTER_FRAME_HEIGHT * 100}%`,
  width: `${SHOP_CAP_OVERLAY_BOUNDS.width / CHARACTER_FRAME_WIDTH * 100}%`,
  height: 'auto',
  right: 'auto',
  bottom: 'auto',
  objectFit: 'contain',
  pointerEvents: 'none',
  zIndex: 20,
};

const FRAME_OVERLAY_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'fill',
  pointerEvents: 'none',
  zIndex: 20,
};

export const CharacterParts = ({ equipmentIds, weaponId, className }: {
  equipmentIds: readonly string[];
  weaponId: string;
  className: string;
}) => {
  const clothing = clothingLayers(equipmentIds);
  const headwear = headwearLayers(equipmentIds);
  const baseClothing = clothing.filter(layer => !headwear.some(head =>
    head.itemId === layer.itemId && head.part === layer.part
  ));
  const includeRightHand = !heldWeaponPath(weaponId);
  const sources = [...bodyLayers(includeRightHand), ...baseClothing].map(layer => layer.src);
  const url = useComposite(sources);

  return <>
    {url && <img className={`partLayer ${className}`} src={url} alt="" aria-hidden="true" data-character-layer="body" />}
    {headwear.map((layer, index) => (
      <img
        key={`${layer.itemId ?? 'headwear'}-${index}`}
        className={`partLayer ${className}`}
        style={layer.itemId === 'shop_cap' ? CAP_OVERLAY_STYLE : FRAME_OVERLAY_STYLE}
        src={layer.src}
        alt=""
        aria-hidden="true"
        draggable={false}
        data-character-layer="headwear"
        data-item-id={layer.itemId}
      />
    ))}
  </>;
};

// Манжета рисуется поверх чистого оружия и общей кисти, чтобы закрыть стык рукава.
export const CuffLayer = ({ equipmentIds, className }: { equipmentIds: readonly string[]; className: string }) => {
  const sources = cuffLayers(equipmentIds).map(layer => layer.src);
  const url = useComposite(sources);
  return url ? <img className={`partLayer ${className}`} src={url} alt="" aria-hidden="true" /> : null;
};
