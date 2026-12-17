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

// Слой оружия — цельная авторская иллюстрация с правильным хватом.
// Для известного оружия используем базовый спрайт без правой кисти.
export const characterSpritePath = (weaponId: string): string =>
  heldWeaponPath(weaponId) ? '/characters/survivor-no-right-hand.png' : '/pers1.png';

// Превью для карточки магазина: тот же файл, обрезанный по содержимому —
// в кадре остаются нарисованная кисть и ствол, видно посадку в руке.
export const heldWeaponPreviewPath = (id: string): string | undefined =>
  heldWeaponPath(id) ? `/characters/weapons/hand/${id}.png` : undefined;
