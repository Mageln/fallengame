"""Publish prop-only weapon sprites and tight, hand-free store previews.

The source art in ``tools/weapon-layers/_source`` keeps the original authored
weapon-and-hand composites for provenance. ``build-weapon-layers.py`` removes
the embedded hands and writes the full-frame prop layers beside this script.
This publisher copies those props to ``public`` and crops store previews from
the same clean layers. The character's original right fist is a separate DOM
layer; the left fist is mirrored from that same source art.
"""
from pathlib import Path

from PIL import Image

from weapon_hand_poses import SHOP_WEAPON_IDS, SUPPORTED_WEAPON_IDS

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/weapon-layers/_source'
LAYERS = ROOT / 'tools/weapon-layers'
WEAPONS = ROOT / 'public/characters/weapons'
PREVIEWS = WEAPONS / 'hand'
FRAME = (402, 600)
PREVIEW_PAD = 4


def crop_preview(image: Image.Image) -> Image.Image:
    """Crop only the visible prop, leaving a small transparent margin."""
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
    layer_files = {
        path.stem: path for path in LAYERS.glob('*.png')
        if not path.name.startswith('_')
    }
    missing_sources = sorted(expected_ids - source_files.keys())
    unexpected_sources = sorted(source_files.keys() - expected_ids)
    missing_layers = sorted(expected_ids - layer_files.keys())
    unexpected_layers = sorted(layer_files.keys() - expected_ids)
    details = []
    if missing_sources:
        details.append(f'нет исходного оружия: {", ".join(missing_sources)}')
    if unexpected_sources:
        details.append(f'неизвестные исходники: {", ".join(unexpected_sources)}')
    if missing_layers:
        details.append(f'нет слоя оружия без кисти: {", ".join(missing_layers)}')
    if unexpected_layers:
        details.append(f'неизвестные слои: {", ".join(unexpected_layers)}')
    if details:
        raise SystemExit('; '.join(details))

    WEAPONS.mkdir(parents=True, exist_ok=True)
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    for weapon_id in sorted(expected_ids):
        layer_path = layer_files[weapon_id]
        with Image.open(layer_path) as image:
            prop = image.convert('RGBA')
        if prop.size != FRAME:
            raise SystemExit(
                f'{layer_path} must be 402×600, got {prop.size}'
            )
        if prop.getchannel('A').getbbox() is None:
            raise SystemExit(f'{layer_path} contains no visible weapon')

        prop.save(WEAPONS / f'{weapon_id}.png')
        if weapon_id in SHOP_WEAPON_IDS:
            crop_preview(prop).save(PREVIEWS / f'{weapon_id}.png')

    print(
        f'готово: {len(expected_ids)} спрайтов оружия без кисти → '
        f'{WEAPONS.relative_to(ROOT)}; '
        f'{len(SHOP_WEAPON_IDS)} превью без кисти → '
        f'{PREVIEWS.relative_to(ROOT)}'
    )


if __name__ == '__main__':
    main()
