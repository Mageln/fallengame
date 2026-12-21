import type { CSSProperties, RefObject } from 'react';
import type { PartImage } from '../partComposite';
import {
  CHARACTER_FRAME_HEIGHT,
  CHARACTER_FRAME_WIDTH,
  SHOP_CAP_OVERLAY_BOUNDS,
} from '../../game/characterParts';
import { clothingEffect, EFFECT_COLORS, isSuit, isSuitLines } from '../../game/clothingVisuals';
import { clothingSlot } from '../../game/shopCatalog';
import type { ClothingEffect } from '../../game/shopCatalog';
import styles from '../../style/PrisonCanvas/PrisonCanvas.module.scss';
import '../ClothingLayers.scss';

interface CanvasCharacterLayersProps {
  layerRootRef: RefObject<HTMLDivElement>;
  frameRef: RefObject<HTMLDivElement>;
  artworkRef: RefObject<HTMLDivElement>;
  partLayers: PartImage[];
  cuffImages: PartImage[];
  clothingImages: HTMLImageElement[];
  heldWeaponImage: HTMLImageElement | null;
  heldWeaponHandImage: HTMLImageElement | null;
  capImage: HTMLImageElement | null;
}

interface GarmentGroup {
  id: string;
  layers: PartImage[];
}

const usableImage = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
  Boolean(image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);

const sourceOf = (image: HTMLImageElement): string => image.currentSrc || image.src;
const clothingIdOf = (image: HTMLImageElement): string => image.dataset?.clothingId ?? '';
const layerKindFor = (id: string): 'headwear' | 'clothing' =>
  clothingSlot(id) === 'head' ? 'headwear' : 'clothing';

const glowFor = (id: string): ClothingEffect | undefined =>
  isSuit(id) || isSuitLines(id) ? 'fire' : clothingEffect(id);

const garmentStyle = (id: string, order: number): CSSProperties => {
  const effect = glowFor(id);
  return {
    zIndex: order,
    ...(effect ? { '--clothing-glow': EFFECT_COLORS[effect] } as CSSProperties : {}),
  };
};

const groupClothingParts = (layers: PartImage[]): GarmentGroup[] => {
  const groups: GarmentGroup[] = [];
  for (const layer of layers) {
    if (layer.kind !== 'clothing') continue;
    const id = layer.itemId ?? '__clothing__';
    let group = groups.find(candidate => candidate.id === id);
    if (!group) {
      group = { id, layers: [] };
      groups.push(group);
    }
    group.layers.push(layer);
  }
  return groups;
};

const hasCompleteParts = (layers: PartImage[]): boolean =>
  layers.length > 0 && layers.every(layer => usableImage(layer.image));

/**
 * Clothing, the full-size hand-free weapon sprite, its shared hand, and the cuff
 * are real DOM images. Their 402×600 artwork is a sibling of the compact body
 * frame so its overflow cannot inflate the characterFrame's inspector bounds.
 * All layers are positioned and animated from the same canvas body geometry.
 */
export const CanvasCharacterLayers = ({
  layerRootRef,
  frameRef,
  artworkRef,
  partLayers,
  cuffImages,
  clothingImages,
  heldWeaponImage,
  heldWeaponHandImage,
  capImage,
}: CanvasCharacterLayersProps) => {
  const detailedParts = hasCompleteParts(partLayers);
  const garmentGroups = detailedParts ? groupClothingParts(partLayers) : [];
  const effectImages = clothingImages.filter(image => isSuitLines(clothingIdOf(image)) && usableImage(image));
  const fallbackClothing = detailedParts
    ? []
    : clothingImages.filter(image => !isSuitLines(clothingIdOf(image)) && usableImage(image));
  const readyCap = usableImage(capImage) ? capImage : null;
  const readyWeapon = usableImage(heldWeaponImage) ? heldWeaponImage : null;
  const readyWeaponHand = readyWeapon && usableImage(heldWeaponHandImage) ? heldWeaponHandImage : null;
  const cuffsReady = cuffImages.length > 0 && cuffImages.every(layer => usableImage(layer.image));
  const cuffId = cuffImages[0]?.itemId ?? '';
  const capStyle: CSSProperties | undefined = readyCap ? {
    left: `${SHOP_CAP_OVERLAY_BOUNDS.x / CHARACTER_FRAME_WIDTH * 100}%`,
    top: `${SHOP_CAP_OVERLAY_BOUNDS.y / CHARACTER_FRAME_HEIGHT * 100}%`,
    width: `${SHOP_CAP_OVERLAY_BOUNDS.width / CHARACTER_FRAME_WIDTH * 100}%`,
    height: `${(SHOP_CAP_OVERLAY_BOUNDS.width * readyCap.naturalHeight / readyCap.naturalWidth) / CHARACTER_FRAME_HEIGHT * 100}%`,
    zIndex: 1200,
  } : undefined;

  return (
    <div ref={layerRootRef} className={styles.characterLayers} aria-hidden="true" data-character-dom-layers="true">
      <div ref={frameRef} className={styles.characterFrame} />
      <div ref={artworkRef} className={styles.characterArtwork}>
        {detailedParts ? garmentGroups.map((group, index) => (
          <div
            key={`parts-${group.id}`}
            className={`${styles.characterGarment}${glowFor(group.id) ? ' animated-clothing' : ''}`}
            style={garmentStyle(group.id, 10 + index)}
            data-character-layer={layerKindFor(group.id)}
            data-item-id={group.id}
          >
            {group.layers.map((layer, partIndex) => (
              <img
                key={`${layer.part}-${partIndex}`}
                className={styles.characterLayerImage}
                src={sourceOf(layer.image)}
                alt=""
                draggable={false}
              />
            ))}
          </div>
        )) : fallbackClothing.map((image, index) => {
          const id = clothingIdOf(image);
          return (
            <div
              key={`image-${id}-${index}`}
              className={`${styles.characterGarment}${glowFor(id) ? ' animated-clothing' : ''}`}
              style={garmentStyle(id, 10 + index)}
              data-character-layer={layerKindFor(id)}
              data-item-id={id}
            >
              <img className={styles.characterLayerImage} src={sourceOf(image)} alt="" draggable={false} />
            </div>
          );
        })}

        {effectImages.map((image, index) => {
          const id = clothingIdOf(image);
          return (
            <div
              key={`effect-${id}-${index}`}
              className={`${styles.characterGarment}${glowFor(id) ? ' animated-clothing' : ''}`}
              style={garmentStyle(id, 100 + index)}
              data-character-layer="clothing"
              data-item-id={id}
              data-character-effect="true"
            >
              <img className={styles.characterLayerImage} src={sourceOf(image)} alt="" draggable={false} />
            </div>
          );
        })}

        {readyWeapon && (
          <img
            className={`${styles.characterLayerImage} ${styles.characterWeapon}`}
            src={sourceOf(readyWeapon)}
            alt=""
            draggable={false}
            data-character-layer="weapon"
          />
        )}

        {readyWeaponHand && (
          <img
            className={`${styles.characterLayerImage} ${styles.characterWeaponHand}`}
            src={sourceOf(readyWeaponHand)}
            alt=""
            draggable={false}
            data-character-layer="weapon-hand"
          />
        )}

        {cuffsReady && (
          <div
            className={`${styles.characterGarment} ${styles.characterCuff}${glowFor(cuffId) ? ' animated-clothing' : ''}`}
            style={garmentStyle(cuffId, 1100)}
            data-character-layer="cuff"
            data-item-id={cuffId}
          >
            {cuffImages.map((layer, index) => (
              <img
                key={`${layer.part}-${index}`}
                className={styles.characterLayerImage}
                src={sourceOf(layer.image)}
                alt=""
                draggable={false}
              />
            ))}
          </div>
        )}

        {readyCap && capStyle && (
          <img
            className={`${styles.characterLayerImage} ${styles.characterCap}`}
            style={capStyle}
            src={sourceOf(readyCap)}
            alt=""
            draggable={false}
            data-character-layer="cap"
            data-item-id="shop_cap"
          />
        )}
      </div>
    </div>
  );
};
