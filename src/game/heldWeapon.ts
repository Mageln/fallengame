// Full-size transparent overlays share the exact 402×600 coordinates of pers1.png.
// Explicit allowlist prevents arbitrary paths from old or untrusted saves.
const ids = [
  'rusty_pistol', 'rusty_crowbar', 'butcher_cleaver', 'nailed_bat', 'fireman_axe',
  'urban_machete', 'cold_dawn_katana', 'sawed_off', 'ppsh_violin', 'akm_veteran',
  'mosin_quiet', 'nail_launcher', 'pipe_shotgun', 'cleaner_flamer', 'molotov', 'hedgehog_grenade',
  'shop_bat', 'shop_pistol', 'shop_smg', 'shop_rifle',
  'shop_awp', 'shop_deagle', 'shop_m4a4', 'shop_branch',
] as const;

type WeaponId = typeof ids[number];
export type HeldWeaponPose = {
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  pivotX: number;
  pivotY: number;
};

const WEAPON_FRAME = { width: 402, height: 600 } as const;
export const DEFAULT_HELD_WEAPON_POSE: HeldWeaponPose = {
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
  // Grip target used by the authored weapon poses in the same 402×600 frame.
  pivotX: 268,
  pivotY: 324,
};

// Add per-weapon adjustments here in source-frame pixels. Positive X moves
// right, positive Y moves down, and positive rotation is clockwise.
// Example: shop_bat: { offsetX: 4, offsetY: -2, rotationDeg: 6 }
type HeldWeaponPoseOverrides = Readonly<Partial<Record<WeaponId, Partial<HeldWeaponPose>>>>;
export const HELD_WEAPON_POSE_OVERRIDES: HeldWeaponPoseOverrides = {};

export const resolveHeldWeaponPose = (
  weaponId: string,
  overrides: HeldWeaponPoseOverrides = HELD_WEAPON_POSE_OVERRIDES,
): HeldWeaponPose => ({
  ...DEFAULT_HELD_WEAPON_POSE,
  ...(overrides[weaponId as WeaponId] ?? {}),
});

const framePercent = (value: number, dimension: number): string =>
  `${Number((value / dimension * 100).toFixed(4))}%`;

export const weaponPoseStyle = (pose: HeldWeaponPose) => ({
  transform: `translate(${framePercent(pose.offsetX, WEAPON_FRAME.width)}, ${framePercent(pose.offsetY, WEAPON_FRAME.height)}) rotate(${pose.rotationDeg}deg)`,
  transformOrigin: `${framePercent(pose.pivotX, WEAPON_FRAME.width)} ${framePercent(pose.pivotY, WEAPON_FRAME.height)}`,
});

export const heldWeaponTransformStyle = (weaponId: string) =>
  weaponPoseStyle(resolveHeldWeaponPose(weaponId));

// Default alias so both `import { heldWeaponTransformStyle } ...` and
// `import heldWeaponTransformStyle from '.../heldWeapon'` resolve (TS2305 fix).
export default heldWeaponTransformStyle;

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
