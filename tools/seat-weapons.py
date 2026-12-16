"""Seat weapon props in the character's hand and build their public sprites.

All assets share the 402×600 character frame. Each prop is positioned by its
own grip point, then the weapon-specific hand is drawn over it. Shop weapons
also get an unoccluded hand-and-weapon crop for the store: the gameplay sprite
masks the forearm, but a standalone thumbnail has no arm to hide those pixels.

The layers are prepared by ``build-weapon-layers.py`` and
``build-weapon-hands.py``:
  ``<id>.png`` — prop without the common hand;
  ``hands/<id>.png`` — full-frame hand pose for this weapon;
  ``hand-overrides/<id>.png`` — optional manual hand override.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from weapon_hand_poses import (
    GRIP_TARGET_FOR_POSE,
    HAND_POSE_FOR_WEAPON,
    SHOP_WEAPON_IDS,
)

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ROOT / 'tools/weapon-layers'
WEAPONS = ROOT / 'public/characters/weapons'
PREVIEWS = WEAPONS / 'hand'
PARTS = ROOT / 'public/characters/parts'
HANDS = LAYERS / 'hands'
FRAME = (402, 600)
PREVIEW_PAD = 4
SMALL_COMPONENT_AREA = 64

# Grip point in the source layer, not the centre of the whole weapon. For
# rifles it is the pistol grip/trigger area; for melee weapons it is the handle.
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
    'shop_awp': (263.0, 370.0),
    'shop_bat': (250.0, 410.0),
    'shop_branch': (258.0, 350.0),
    'shop_deagle': (285.0, 352.0),
    'shop_knuckles': (274.0, 343.0),
    'shop_m4a4': (274.0, 402.0),
    'shop_pistol': (286.0, 342.0),
    'shop_rifle': (257.0, 394.0),
    'shop_smg': (267.0, 405.0),
    'urban_machete': (250.0, 365.0),
}

# A knuckle-duster has no handle: rotate its long edge across the knuckles and
# scale it down to the fist. Angles follow Pillow's counter-clockwise convention.
PROP_TRANSFORMS: dict[str, tuple[float, float]] = {
    'shop_knuckles': (-45.0, 0.70),
}

# The duster sits on the outside of the fist; all handled weapons sit behind it.
PROP_IN_FRONT_OF_HAND = frozenset({'shop_knuckles'})

# The weapon must not cover the character's right upper arm or forearm in-game.
ARM_PARTS = ('upper_arm_right.png', 'forearm_right.png')


def arm_mask() -> np.ndarray:
    """Return the character pixels that must be drawn in front of a prop."""
    mask = np.zeros((FRAME[1], FRAME[0]), bool)
    for name in ARM_PARTS:
        part = Image.open(PARTS / name).convert('RGBA')
        mask |= np.asarray(part.getchannel('A')) > 24
    return mask


def remove_small_components(prop: Image.Image, minimum_area: int) -> Image.Image:
    """Drop isolated alpha specks without trimming connected weapon details."""
    pixels = np.asarray(prop.convert('RGBA')).copy()
    visible = pixels[..., 3] > 8
    seen = np.zeros(visible.shape, dtype=bool)
    height, width = visible.shape

    for y, x in zip(*np.nonzero(visible)):
        if seen[y, x]:
            continue
        seen[y, x] = True
        stack = [(int(y), int(x))]
        component = []
        while stack:
            cy, cx = stack.pop()
            component.append((cy, cx))
            for ny in range(max(0, cy - 1), min(height, cy + 2)):
                for nx in range(max(0, cx - 1), min(width, cx + 2)):
                    if visible[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        if len(component) < minimum_area:
            ys, xs = zip(*component)
            pixels[np.asarray(ys), np.asarray(xs), 3] = 0

    return Image.fromarray(pixels, 'RGBA')


def seat(
    prop: Image.Image,
    grip: tuple[float, float],
    target: tuple[float, float],
) -> Image.Image:
    """Translate a prop so its chosen grip point meets the hand target."""
    dx = int(round(target[0] - grip[0]))
    dy = int(round(target[1] - grip[1]))
    out = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    out.paste(prop, (dx, dy))
    return out


def seat_transformed(
    prop: Image.Image,
    weapon_id: str,
    target: tuple[float, float],
) -> Image.Image:
    """Apply a per-weapon rotation/scale around its grip, then seat it."""
    grip = GRIP[weapon_id]
    angle, scale = PROP_TRANSFORMS.get(weapon_id, (0.0, 1.0))
    if angle == 0.0 and scale == 1.0:
        return seat(prop, grip, target)

    rotated = prop.convert('RGBa').rotate(
        angle,
        resample=Image.Resampling.BICUBIC,
        center=grip,
        expand=False,
    ).convert('RGBA')
    bounds = rotated.getchannel('A').getbbox()
    if bounds is None:
        return Image.new('RGBA', FRAME, (0, 0, 0, 0))

    cropped = rotated.crop(bounds)
    scaled_size = (
        max(1, int(round(cropped.width * scale))),
        max(1, int(round(cropped.height * scale))),
    )
    cropped = cropped.convert('RGBa').resize(
        scaled_size, Image.Resampling.LANCZOS
    ).convert('RGBA')
    pivot = (
        (grip[0] - bounds[0]) * scale,
        (grip[1] - bounds[1]) * scale,
    )
    dx = int(round(target[0] - pivot[0]))
    dy = int(round(target[1] - pivot[1]))
    out = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    out.alpha_composite(cropped, (dx, dy))
    return out


def composite_weapon(
    prop: Image.Image,
    hand: Image.Image,
    weapon_id: str,
) -> Image.Image:
    """Compose with the correct per-weapon occlusion order."""
    if weapon_id not in PROP_IN_FRONT_OF_HAND:
        # Preserve the exact transparent RGB from the seated prop for the
        # existing non-knuckle gameplay sprites, then place the hand above it.
        canvas = prop.copy()
        canvas.alpha_composite(hand)
        return canvas

    canvas = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    canvas.alpha_composite(hand)
    canvas.alpha_composite(prop)
    return canvas


def crop_preview(image: Image.Image) -> Image.Image:
    """Crop a standalone store preview to visible pixels with a small pad."""
    alpha = image.getchannel('A').point(lambda value: 255 if value > 8 else 0)
    bounds = alpha.getbbox()
    if bounds is None:
        raise ValueError('cannot crop an empty weapon preview')
    left, top, right, bottom = bounds
    box = (
        max(0, left - PREVIEW_PAD),
        max(0, top - PREVIEW_PAD),
        min(image.width, right + PREVIEW_PAD),
        min(image.height, bottom + PREVIEW_PAD),
    )
    return image.crop(box)


def main() -> None:
    arm = arm_mask()
    missing_grips = []
    missing_hands = []
    count = 0
    preview_count = 0
    PREVIEWS.mkdir(parents=True, exist_ok=True)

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
        if weapon_id in SHOP_WEAPON_IDS:
            prop = remove_small_components(prop, SMALL_COMPONENT_AREA)
        seated = seat_transformed(
            prop, weapon_id, GRIP_TARGET_FOR_POSE[pose]
        )
        hand = Image.open(hand_path).convert('RGBA')
        if hand.size != FRAME:
            raise SystemExit(f'{hand_path} must be 402×600, got {hand.size}')

        # The standalone shop crop has no character arm to cover the prop, so
        # retain the complete transformed weapon there.
        if weapon_id in SHOP_WEAPON_IDS:
            preview = composite_weapon(seated, hand, weapon_id)
            crop_preview(preview).save(PREVIEWS / f'{weapon_id}.png')
            preview_count += 1

        # In the game sprite, preserve the arm's foreground overlap, then place
        # the hand and prop in the selected order.
        game_prop = np.asarray(seated).copy()
        game_prop[arm, 3] = 0
        game = composite_weapon(
            Image.fromarray(game_prop, 'RGBA'), hand, weapon_id
        )
        game.save(WEAPONS / f'{weapon_id}.png')
        count += 1

    if missing_grips:
        raise SystemExit(f'нет точки хвата: {", ".join(missing_grips)}')
    if missing_hands:
        raise SystemExit(
            f'нет слоя кисти/позы: {", ".join(missing_hands)}; '
            'run tools/build-weapon-hands.py'
        )
    print(
        f'готово: {count} стволов с индивидуальными кистями → '
        f'{WEAPONS.relative_to(ROOT)}; '
        f'{preview_count} превью магазина без маски предплечья → '
        f'{PREVIEWS.relative_to(ROOT)}'
    )


if __name__ == '__main__':
    main()
