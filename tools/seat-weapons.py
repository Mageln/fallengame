"""Publish the artist-authored weapon-and-hand composites without re-seating them.

The source PNGs in ``tools/weapon-layers/_source`` are already drawn in the
character's 402×600 frame. Each contains its own hand wrapping the correct part
of the weapon. Moving only the prop or replacing that hand with the idle closed
fist makes the hand look detached, so gameplay sprites preserve the original
composite and coordinates exactly.

The store thumbnails are tight crops of the same complete artwork, keeping the
grip visible.
"""
from pathlib import Path
from shutil import copyfile

from PIL import Image

from weapon_hand_poses import SHOP_WEAPON_IDS, SUPPORTED_WEAPON_IDS

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/weapon-layers/_source'
WEAPONS = ROOT / 'public/characters/weapons'
PREVIEWS = WEAPONS / 'hand'
FRAME = (402, 600)
PREVIEW_PAD = 4


def crop_preview(image: Image.Image) -> Image.Image:
    """Crop the whole held-weapon artwork with a small transparent margin."""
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
    expected_ids = set(SUPPORTED_WEAPON_IDS)
    source_files = {path.stem: path for path in SOURCE.glob('*.png')}
    missing = sorted(expected_ids - source_files.keys())
    unexpected = sorted(source_files.keys() - expected_ids)
    if missing or unexpected:
        details = []
        if missing:
            details.append(f'нет исходного оружия: {", ".join(missing)}')
        if unexpected:
            details.append(f'неизвестные спрайты: {", ".join(unexpected)}')
        raise SystemExit('; '.join(details))

    WEAPONS.mkdir(parents=True, exist_ok=True)
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    for weapon_id in sorted(expected_ids):
        source_path = source_files[weapon_id]
        with Image.open(source_path) as image:
            original = image.convert('RGBA')
        if original.size != FRAME:
            raise SystemExit(
                f'{source_path} must be 402×600, got {original.size}'
            )

        # Keep the original PNG byte-for-byte: its hand, grip, and weapon are
        # one coherent illustration already aligned to the character's wrist.
        copyfile(source_path, WEAPONS / f'{weapon_id}.png')
        if weapon_id in SHOP_WEAPON_IDS:
            crop_preview(original).save(PREVIEWS / f'{weapon_id}.png')

    print(
        f'готово: {len(expected_ids)} авторских спрайтов с цельным хватом → '
        f'{WEAPONS.relative_to(ROOT)}; '
        f'{len(SHOP_WEAPON_IDS)} превью магазина → '
        f'{PREVIEWS.relative_to(ROOT)}'
    )


if __name__ == '__main__':
    main()
