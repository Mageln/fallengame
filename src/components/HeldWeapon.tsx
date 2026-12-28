import { useEffect, useState } from 'react';
import { heldWeaponPath, heldWeaponTransformStyle } from '../game/heldWeapon';

// The weapon layer is one authored 402×600 composite that already includes the
// character's gripping hand at the correct wrist position.
export const HeldWeapon = ({ weaponId, className, applyGameplayPose = false }: {
  weaponId: string;
  className: string;
  // Opt-in keeps catalog and clothing-preview placement unchanged.
  applyGameplayPose?: boolean;
}) => {
  const src = heldWeaponPath(weaponId);
  // The weapon must not linger from the previous selection while a new one loads.
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => { setLoaded(null); }, [src]);
  if (!src) return null;
  return <img className={className} src={src} alt="" aria-hidden="true"
    data-loaded={loaded === src ? 'true' : undefined}
    data-character-layer="weapon"
    style={{
      ...(applyGameplayPose ? heldWeaponTransformStyle(weaponId) : {}),
      opacity: loaded === src ? undefined : 0,
    }}
    onLoad={() => setLoaded(src)} onError={() => setLoaded(null)} />;
};
