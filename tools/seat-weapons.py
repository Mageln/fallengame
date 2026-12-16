"""Сажает ствол в ладонь персонажа.

В кадре 402×600 у каждого оружия два слоя: сам ствол и нарисованная кисть.
Кисть во всех файлах одна и та же и стоит на запястье правой руки, поэтому её
координаты не меняются. Стволы же лежали по кадру «на глазок»: рукоять
оказывалась рядом с ладонью или в стороне, и рука выглядела отдельно от
оружия.

Скрипт берёт слой ствола (без кисти), переносит его так, чтобы точка хвата
совпала с центром ладони, вырезает то, что оказалось под рукой, и кладёт
сверху кисть — пальцы оказываются поверх рукояти.

Слои лежат в tools/weapon-layers (их готовит tools/build-weapon-layers.py):
  `<id>.png` — ствол без кисти и без дырки под ней;
  `_hand.png` — нарисованная кисть, одна и та же во всех файлах.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ROOT / 'tools/weapon-layers'
WEAPONS = ROOT / 'public/characters/weapons'
PARTS = ROOT / 'public/characters/parts'
HAND = LAYERS / '_hand.png'
FRAME = (402, 600)

# Ладонь: кисть занимает 251..290 × 302..353, пальцы сжаты на 312..350.
GRIP_TARGET = (273.0, 334.0)

# Точка хвата в координатах слоя ствола — центр рукояти, а не ствола.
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


def seat(prop: Image.Image, grip: tuple[float, float]) -> Image.Image:
    """Переносит ствол: точка хвата встаёт в центр ладони."""
    dx = int(round(GRIP_TARGET[0] - grip[0]))
    dy = int(round(GRIP_TARGET[1] - grip[1]))
    out = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    out.paste(prop, (dx, dy))
    return out


def main() -> None:
    arm = arm_mask()
    hand = Image.open(HAND).convert('RGBA')
    missing = []
    count = 0
    for prop_path in sorted(LAYERS.glob('*.png')):
        name = prop_path.name
        if name.startswith('_'):
            continue
        weapon_id = prop_path.stem
        if weapon_id not in GRIP:
            missing.append(weapon_id)
            continue
        prop = Image.open(prop_path).convert('RGBA')
        canvas = seat(prop, GRIP[weapon_id])
        pixels = np.array(canvas)
        pixels[arm, 3] = 0
        canvas = Image.fromarray(pixels, 'RGBA')
        canvas.alpha_composite(hand)
        canvas.save(WEAPONS / f'{weapon_id}.png')
        count += 1
    if missing:
        raise SystemExit(f'нет точки хвата: {", ".join(missing)}')
    print(f'готово: {count} стволов → {WEAPONS.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
