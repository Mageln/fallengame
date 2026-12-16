"""Сажает оружие в индивидуальный хват персонажа.

Кадр 402×600 у всех слоёв общий. Пропс сдвигается к точке хвата выбранной
для конкретной позы; затем поверх него кладётся прозрачная кисть именно этого
оружия. По умолчанию позы распределены по типу хвата (стрельба / кулак), но
каждую можно заменить файлом `hand-overrides/<id>.png`.

Слои в tools/weapon-layers готовят build-weapon-layers.py и
build-weapon-hands.py:
  `<id>.png` — проп без кисти;
  `hands/<id>.png` — отдельный полноразмерный слой кисти;
  `hand-overrides/<id>.png` — необязательная ручная версия для одного оружия.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from weapon_hand_poses import GRIP_TARGET_FOR_POSE, HAND_POSE_FOR_WEAPON

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ROOT / 'tools/weapon-layers'
WEAPONS = ROOT / 'public/characters/weapons'
PARTS = ROOT / 'public/characters/parts'
HANDS = LAYERS / 'hands'
FRAME = (402, 600)

# Точка хвата в координатах слоя оружия — центр рукояти, а не ствола.
# У пистолетов это рукоять под ладонью, у винтовок — пистолетная рукоять
# у спускового крючка: иначе кисть сжимает магазин, цевьё или затвор.
GRIP: dict[str, tuple[float, float]] = {
    'akm_veteran': (287.0, 379.0),
    'butcher_cleaver': (250.0, 355.0),
    'cleaner_flamer': (245.0, 360.0),
    'cold_dawn_katana': (280.0, 352.0),
    'fireman_axe': (245.0, 385.0),
    'hedgehog_grenade': (270.0, 345.0),
    'molotov': (262.0, 330.0),
    'mosin_quiet': (280.0, 355.0),
    'nail_launcher': (255.0, 372.0),
    'nailed_bat': (230.0, 390.0),
    'pipe_shotgun': (258.0, 370.0),
    'ppsh_violin': (262.0, 354.0),
    'rusty_crowbar': (235.0, 400.0),
    'rusty_pistol': (286.0, 342.0),
    'sawed_off': (260.0, 344.0),
    'shop_awp': (275.0, 405.0),
    'shop_bat': (250.0, 410.0),
    'shop_branch': (230.0, 310.0),
    'shop_deagle': (286.0, 352.0),
    'shop_knuckles': (265.0, 345.0),
    'shop_m4a4': (290.0, 405.0),
    'shop_pistol': (286.0, 342.0),
    'shop_rifle': (267.0, 414.0),
    'shop_smg': (282.0, 405.0),
    'urban_machete': (250.0, 365.0),
}

# Правая рука рисуется раньше оружия, поэтому ствол не должен ложиться
# поверх предплечья: вырезаем его пиксели в области руки.
ARM_PARTS = ('upper_arm_right.png', 'forearm_right.png')


def arm_mask() -> np.ndarray:
    mask = np.zeros((FRAME[1], FRAME[0]), bool)
    for name in ARM_PARTS:
        part = Image.open(PARTS / name).convert('RGBA')
        mask |= np.array(part)[..., 3] > 24
    return mask


def seat(
    prop: Image.Image,
    grip: tuple[float, float],
    target: tuple[float, float],
) -> Image.Image:
    """Переносит проп так, чтобы точка хвата легла в центр выбранной позы."""
    dx = int(round(target[0] - grip[0]))
    dy = int(round(target[1] - grip[1]))
    out = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    out.paste(prop, (dx, dy))
    return out


def main() -> None:
    arm = arm_mask()
    missing_grips = []
    missing_hands = []
    count = 0
    for prop_path in sorted(LAYERS.glob('*.png')):
        if prop_path.name.startswith('_'):
            continue
        weapon_id = prop_path.stem
        pose = HAND_POSE_FOR_WEAPON.get(weapon_id)
        hand_path = HANDS / f'{weapon_id}.png'
        if weapon_id not in GRIP:
            missing_grips.append(weapon_id)
            continue
        if pose not in GRIP_TARGET_FOR_POSE or not hand_path.is_file():
            missing_hands.append(weapon_id)
            continue

        prop = Image.open(prop_path).convert('RGBA')
        canvas = seat(prop, GRIP[weapon_id], GRIP_TARGET_FOR_POSE[pose])
        pixels = np.array(canvas)
        pixels[arm, 3] = 0
        canvas = Image.fromarray(pixels, 'RGBA')
        hand = Image.open(hand_path).convert('RGBA')
        if hand.size != FRAME:
            raise SystemExit(f'{hand_path} must be 402×600, got {hand.size}')
        canvas.alpha_composite(hand)
        canvas.save(WEAPONS / f'{weapon_id}.png')
        count += 1

    if missing_grips:
        raise SystemExit(f'нет точки хвата: {", ".join(missing_grips)}')
    if missing_hands:
        raise SystemExit(f'нет слоя кисти/позы: {", ".join(missing_hands)}; run tools/build-weapon-hands.py')
    print(f'готово: {count} стволов с индивидуальными кистями → {WEAPONS.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
