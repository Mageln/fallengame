"""Build optional hand layers for diagnostics and grip experiments.

The per-weapon PNGs under ``tools/weapon-layers/hands`` are independent outputs
and may be overridden in ``hand-overrides/<weapon-id>.png``. They are not part
of the gameplay publishing path: ``seat-weapons.py`` uses the original full
weapon-and-hand composites so each artist-drawn grip remains intact.

Run this after ``build-weapon-layers.py`` only when inspecting split layers.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from weapon_hand_poses import HAND_POSE_FOR_WEAPON

ROOT = Path(__file__).resolve().parents[1]
LAYERS = ROOT / 'tools/weapon-layers'
POSES = LAYERS / 'hand-poses'
HANDS = LAYERS / 'hands'
OVERRIDES = LAYERS / 'hand-overrides'
FRAME = (402, 600)


def extract_closed_fist() -> Image.Image:
    """Extract only the closed right fist by diffing the original portrait with
    the matching portrait where the right hand was removed.
    """
    full = np.asarray(Image.open(ROOT / 'public/pers1.png').convert('RGBA'))
    without_hand = np.asarray(Image.open(ROOT / 'public/characters/survivor-no-right-hand.png').convert('RGBA'))
    if full.shape != without_hand.shape or full.shape[1::-1] != FRAME:
        raise SystemExit('pers1.png and survivor-no-right-hand.png must both be 402×600')

    changed = np.max(np.abs(full.astype(np.int16) - without_hand.astype(np.int16)), axis=2) > 5
    changed &= full[..., 3] > 0
    if not changed.any():
        raise SystemExit('could not find the original right fist in pers1.png')

    ys, xs = np.nonzero(changed)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    fist = np.zeros_like(full)
    fist[changed] = full[changed]
    crop = Image.fromarray(fist, 'RGBA').crop(box)
    layer = Image.new('RGBA', FRAME, (0, 0, 0, 0))
    layer.alpha_composite(crop, (box[0], box[1]))
    return layer


def main() -> None:
    open_hand_path = LAYERS / '_hand.png'
    if not open_hand_path.is_file():
        raise SystemExit('run tools/build-weapon-layers.py first; missing _hand.png')

    open_hand = Image.open(open_hand_path).convert('RGBA')
    if open_hand.size != FRAME:
        raise SystemExit(f'expected {FRAME} open hand, got {open_hand.size}')

    POSES.mkdir(parents=True, exist_ok=True)
    HANDS.mkdir(parents=True, exist_ok=True)
    pose_images = {
        'open': open_hand,
        'fist': extract_closed_fist(),
    }
    for pose, image in pose_images.items():
        image.save(POSES / f'{pose}.png')

    weapon_ids = {path.stem for path in LAYERS.glob('*.png') if not path.name.startswith('_')}
    missing = sorted(weapon_ids - HAND_POSE_FOR_WEAPON.keys())
    unknown = sorted(HAND_POSE_FOR_WEAPON.keys() - weapon_ids)
    if missing or unknown:
        details = []
        if missing:
            details.append(f'нет позы для: {", ".join(missing)}')
        if unknown:
            details.append(f'нет слоя оружия для: {", ".join(unknown)}')
        raise SystemExit('; '.join(details))

    for weapon_id, pose in sorted(HAND_POSE_FOR_WEAPON.items()):
        override = OVERRIDES / f'{weapon_id}.png'
        hand = Image.open(override).convert('RGBA') if override.is_file() else pose_images[pose]
        if hand.size != FRAME:
            raise SystemExit(f'{override if override.is_file() else POSES / f"{pose}.png"} must be 402×600')
        hand.save(HANDS / f'{weapon_id}.png')

    print(f'готово: {len(weapon_ids)} отдельных слоёв кисти → {HANDS.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
