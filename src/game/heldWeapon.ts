// Full-size transparent overlays share the exact 402×600 coordinates of pers1.png.
// Explicit allowlist prevents arbitrary paths from old or untrusted saves.
const ids = [
  'rusty_pistol', 'rusty_crowbar', 'butcher_cleaver', 'nailed_bat', 'fireman_axe',
  'urban_machete', 'cold_dawn_katana', 'sawed_off', 'ppsh_violin', 'akm_veteran',
  'mosin_quiet', 'nail_launcher', 'pipe_shotgun', 'cleaner_flamer', 'molotov', 'hedgehog_grenade',
  'shop_bat', 'shop_pistol', 'shop_smg', 'shop_rifle',
  'shop_awp', 'shop_deagle', 'shop_m4a4', 'shop_branch',
] as const;
export const heldWeaponPath = (id: string): string | undefined =>
  ids.some(known => known === id) ? `/characters/weapons/${id}.png` : undefined;

// Each weapon PNG is the artist-authored weapon-and-hand composite: the hand
// already wraps the correct grip, so gameplay never overlays another fist.
export const heldWeaponHandPath = (id: string): string | undefined => {
  void id;
  return undefined;
};

// Known weapons use the empty-right-hand body because their composite supplies
// the gripping hand. Unknown saved weapons keep the original portrait.
export const characterSpritePath = (weaponId: string): string =>
  heldWeaponPath(weaponId) ? '/characters/survivor-no-right-hand.png' : '/pers1.png';

// Tight preview crop of the same authored composite; the hand stays visible so
// store cards show how the weapon actually sits in the hand.
export const heldWeaponPreviewPath = (id: string): string | undefined =>
  heldWeaponPath(id) ? `/characters/weapons/hand/${id}.png` : undefined;
