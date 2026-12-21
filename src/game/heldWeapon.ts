// Full-size transparent overlays share the exact 402×600 coordinates of pers1.png.
// Explicit allowlist prevents arbitrary paths from old or untrusted saves.
const ids = [
  'rusty_pistol', 'rusty_crowbar', 'butcher_cleaver', 'nailed_bat', 'fireman_axe',
  'urban_machete', 'cold_dawn_katana', 'sawed_off', 'ppsh_violin', 'akm_veteran',
  'mosin_quiet', 'nail_launcher', 'pipe_shotgun', 'cleaner_flamer', 'molotov', 'hedgehog_grenade',
  'shop_knuckles', 'shop_bat', 'shop_pistol', 'shop_smg', 'shop_rifle',
  'shop_awp', 'shop_deagle', 'shop_m4a4', 'shop_branch',
] as const;
export const heldWeaponPath = (id: string): string | undefined =>
  ids.some(known => known === id) ? `/characters/weapons/${id}.png` : undefined;

// One mirrored copy of the left fist sits above every prop-only weapon layer.
export const heldWeaponHandPath = (id: string): string | undefined =>
  heldWeaponPath(id) ? '/characters/parts/hand_right.png' : undefined;

// Known weapons use the empty-right-hand body; the separate hand is rendered
// over the clean weapon sprite. Unknown saved weapons keep the original portrait.
export const characterSpritePath = (weaponId: string): string =>
  heldWeaponPath(weaponId) ? '/characters/survivor-no-right-hand.png' : '/pers1.png';

// Tight, hand-free preview crop used by the weapon store.
export const heldWeaponPreviewPath = (id: string): string | undefined =>
  heldWeaponPath(id) ? `/characters/weapons/hand/${id}.png` : undefined;
