import { useEffect, useState } from 'react';
import { heldWeaponHandPath, heldWeaponPath } from '../game/heldWeapon';

// Clean weapon props and the shared original right fist are separate layers.
// Both full-frame images use the same 402×600 character coordinates; the hand
// is emitted after the weapon so it visibly wraps around the grip.
export const HeldWeapon = ({ weaponId, className }: { weaponId: string; className: string }) => {
  const src = heldWeaponPath(weaponId);
  const handSrc = heldWeaponHandPath(weaponId);
  // The weapon must not linger from the previous selection while a new one loads.
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => { setLoaded(null); }, [src]);
  if (!src || !handSrc) return null;
  return <>
    <img className={className} src={src} alt="" aria-hidden="true"
      data-loaded={loaded === src ? 'true' : undefined}
      data-character-layer="weapon"
      style={{ opacity: loaded === src ? undefined : 0 }}
      onLoad={() => setLoaded(src)} onError={() => setLoaded(null)} />
    <img className={className} src={handSrc} alt="" aria-hidden="true"
      data-character-layer="weapon-hand"
      style={{ opacity: loaded === src ? undefined : 0 }} />
  </>;
};
