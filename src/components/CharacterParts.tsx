import { useEffect, useState } from 'react';
import { bodyLayers, clothingLayers, cuffLayers } from '../game/characterParts';
import { compositeParts } from './partComposite';
import type { PartImage } from './partComposite';
import './ClothingLayers.scss';

// Портрет собирается из деталей: сначала тело, затем одежда поверх,
// последней — кисть, которая держит оружие (её рисует HeldWeapon поверх оружия).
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

export const CharacterParts = ({ equipmentIds, className }: { equipmentIds: readonly string[]; className: string }) => {
  const sources = [...bodyLayers(), ...clothingLayers(equipmentIds)].map(layer => layer.src);
  const url = useComposite(sources);
  return url ? <img className={`partLayer ${className}`} src={url} alt="" aria-hidden="true" /> : null;
};

// Манжета поверх оружия: кисть в файле ствола обрезана ровно по запястью,
// поэтому рукав прикрывает этот срез и рука выглядит цельной.
export const CuffLayer = ({ equipmentIds, className }: { equipmentIds: readonly string[]; className: string }) => {
  const sources = cuffLayers(equipmentIds).map(layer => layer.src);
  const url = useComposite(sources);
  return url ? <img className={`partLayer ${className}`} src={url} alt="" aria-hidden="true" /> : null;
};
