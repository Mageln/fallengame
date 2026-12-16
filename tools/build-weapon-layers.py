"""Разбирает файлы оружия на два слоя: ствол и нарисованную кисть.

Во всех 25 файлах кисть нарисована одна и та же и лежит поверх ствола:
пиксели кисти одинаковы во всех файлах, а под ней у ствола дырка. Скрипт

1. находит кисть — пиксели, непрозрачные во всех файлах оружия;
2. снимает её со стволов и достраивает ствол под кистью вдоль его оси,
   чтобы при переносе не оставалось выкушенного края;
3. складывает пропы в tools/weapon-layers: `<id>.png` — ствол, `_hand.png` — исходная открытая кисть.
   `tools/build-weapon-hands.py` использует её вместе с оригинальным кулаком,
   чтобы собрать отдельную кисть для каждого оружия.

Достроенная часть лежит внутри силуэта кисти: в кадре её закрывает сама
кисть, поэтому картинка совпадает с исходным файлом.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WEAPONS = ROOT / 'public/characters/weapons'
OUT = ROOT / 'tools/weapon-layers'
SOURCE = OUT / '_source'
FRAME = (402, 600)

# Дырка под кистью не шире ~34 px, поэтому ищем ствол по обе стороны
# на расстоянии до 40 px вдоль его оси.
REACH = 70


def load_original(name: str) -> Image.Image:
    """Исходный файл оружия (как его нарисовали, до посадки в руку) лежит в
    _source — скрипт всегда читает один и тот же источник и его можно
    запускать повторно."""
    return Image.open(SOURCE / f'{name}.png').convert('RGBA')


def main_axis(mask: np.ndarray) -> np.ndarray:
    """Единичный вектор главной оси ствола (метод главных компонент)."""
    ys, xs = np.nonzero(mask)
    points = np.stack([xs, ys], 1).astype(np.float64)
    points -= points.mean(0)
    _, _, components = np.linalg.svd(points, full_matrices=False)
    axis = components[0]
    return axis / np.hypot(*axis)


def bridge_under_hand(pixels: np.ndarray, visible: np.ndarray, gap: np.ndarray) -> np.ndarray:
    """Дорисовывает ствол в дырке под кистью, продолжая его вдоль оси.

    Для каждого пикселя дырки ищем ближайший видимый пиксель ствола в обе
    стороны вдоль оси и берём цвет по расстоянию до них. Если ствола с одной
    из сторон нет, пиксель остаётся прозрачным.
    """
    height, width = visible.shape
    step_x, step_y = main_axis(visible)
    color = pixels.astype(np.float32)
    out = pixels.copy()
    for y, x in zip(*np.nonzero(gap)):
        ends = []
        for sign in (1, -1):
            for distance in range(1, REACH + 1):
                ny = int(round(y + sign * step_y * distance))
                nx = int(round(x + sign * step_x * distance))
                if not (0 <= ny < height and 0 <= nx < width):
                    break
                if visible[ny, nx]:
                    ends.append((distance, color[ny, nx]))
                    break
        if len(ends) == 2:
            (near, near_color), (far, far_color) = ends
            weight = far / (near + far)
            out[y, x] = np.clip(
                near_color * weight + far_color * (1 - weight), 0, 255
            ).astype(np.uint8)
    return out


def main() -> None:
    names = sorted(p.stem for p in SOURCE.glob('*.png'))
    stack = np.stack([np.array(load_original(name)) for name in names])
    hand = (stack[..., 3] > 8).all(0)
    median = np.median(stack.astype(np.int32), 0)

    hand_layer = np.zeros((FRAME[1], FRAME[0], 4), np.uint8)
    hand_layer[hand] = median.astype(np.uint8)[hand]

    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(hand_layer, 'RGBA').save(OUT / '_hand.png')

    restored = 0
    for index, name in enumerate(names):
        pixels = stack[index].copy()
        visible = (pixels[..., 3] > 8) & ~hand
        gap = hand & ~visible
        pixels[hand, 3] = 0
        bridged = bridge_under_hand(pixels, visible, gap)
        restored += int(((bridged[..., 3] > 8) & ~visible).sum())
        Image.fromarray(bridged, 'RGBA').save(OUT / f'{name}.png')
    print(f'слои: {len(names)} стволов + кисть, достроено {restored} px под кистью → {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
