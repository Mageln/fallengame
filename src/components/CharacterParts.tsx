import { useEffect, useState } from 'react';
import { bodyLayers, clothingLayers, weaponHandPath } from '../game/characterParts';
import './ClothingLayers.scss';

// Детали портрета лежат в общих координатах кадра, поэтому растягиваются на весь портрет.
const PART_CLASS = 'partLayer';

// Портрет собирается из деталей: сначала тело, затем одежда поверх,
// последней — кисть, которая держит оружие (её рисует HeldWeapon под оружием).
// Если какая-то деталь не загрузилась, показываем цельный спрайт: портрет без дыр.
// className приходит из панели (там он может быть пустым), но детали всегда
// растягиваются на весь портрет: иначе части уедут друг относительно друга.
const Part = ({ src, className }: { src: string; className: string }) => {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setLoaded(false); }, [src]);
  return <img className={`${PART_CLASS} ${className}`} src={src} alt="" aria-hidden="true"
    style={{ opacity: loaded ? undefined : 0 }}
    onLoad={() => setLoaded(true)} onError={() => setLoaded(false)} />;
};

export const CharacterParts = ({ equipmentIds, className }: { equipmentIds: readonly string[]; className: string }) =>
  <>{[...bodyLayers(), ...clothingLayers(equipmentIds)].map(layer =>
    <Part key={layer.src} src={layer.src} className={className} />)}</>;

// Кисть под оружие: у каждого ствола свой хват, поэтому кисть рисуется поверх оружия.
export const WeaponHand = ({ weaponId, className }: { weaponId: string; className: string }) => {
  const src = weaponHandPath(weaponId);
  return src ? <Part src={src} className={className} /> : null;
};
