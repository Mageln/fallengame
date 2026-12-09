"""Готовит превью «оружие в руке» для карточек магазина.

Файл оружия — полноразмерный кадр 402×600, где ствол занимает небольшую
диагональ. Для магазина обрезаем кадр по содержимому: в превью попадает и
нарисованная кисть, и весь ствол, поэтому видно, как оружие сидит в руке.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'public/characters/weapons'
OUT = SRC / 'hand'
PAD = 4


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    count = 0
    for path in sorted(SRC.glob('*.png')):
        image = Image.open(path).convert('RGBA')
        bbox = image.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        if bbox is None:
            continue
        left, top, right, bottom = bbox
        box = (max(0, left - PAD), max(0, top - PAD),
               min(image.width, right + PAD), min(image.height, bottom + PAD))
        image.crop(box).save(OUT / path.name)
        count += 1
    print(f'готово: {count} превью → {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
