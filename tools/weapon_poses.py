"""Weapon pose table: align each prop with the shared right fist.

Each entry gives the anchor point in the hand-free prop frame, the optional
rotation (degrees, positive counter-clockwise visually) and the target
point, which is the shared fist center. The prop is rotated around its
anchor and then translated so the anchor lands on the target point.
"""
from PIL import Image
# Target point: center of the shared right fist (hand_right.png).
TARGET = (268.0, 324.0)

POSES = {
    # Vertical melee: rotated so the main axis is vertical.
    'shop_bat': {'anchor': (266.0, 322.0), 'rotation': 11.8},
    'nailed_bat': {'anchor': (205.0, 440.0), 'rotation': 12.6},
    'rusty_crowbar': {'anchor': (270.0, 326.0), 'rotation': 23.0},
    # Firearms: keep their authored axis and only move the grip into the fist.
    'shop_pistol': {'anchor': (263.0, 325.0)},
    'rusty_pistol': {'anchor': (263.0, 325.0)},
    'shop_deagle': {'anchor': (270.0, 348.0)},
    'shop_m4a4': {'anchor': (283.0, 405.0)},
    'shop_rifle': {'anchor': (293.0, 368.0)},
    'shop_smg': {'anchor': (292.0, 382.0)},
    'shop_awp': {'anchor': (280.0, 410.0)},
    'akm_veteran': {'anchor': (255.0, 345.0)},
    'ppsh_violin': {'anchor': (268.0, 330.0)},
    'mosin_quiet': {'anchor': (270.0, 340.0)},
    'sawed_off': {'anchor': (268.0, 325.0)},
    'pipe_shotgun': {'anchor': (264.0, 325.0)},
    'nail_launcher': {'anchor': (264.0, 325.0)},
    'cleaner_flamer': {'anchor': (264.0, 325.0)},
}


def apply_pose(image, spec):
    anchor = (float(spec['anchor'][0]), float(spec['anchor'][1]))
    rotation = float(spec.get('rotation', 0.0))
    target = TARGET
    dx = target[0] - anchor[0]
    dy = target[1] - anchor[1]
    rotated = image.rotate(rotation, resample=Image.Resampling.BICUBIC, center=anchor)
    result = Image.new('RGBA', image.size, (0, 0, 0, 0))
    result.alpha_composite(rotated, (round(dx), round(dy)))
    return result
