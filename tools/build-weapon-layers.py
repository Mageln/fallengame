"""Разбирает файлы оружия на два слоя: ствол и нарисованную кисть.

Во всех 25 исходниках есть кисть поверх оружия. Её контур немного меняется,
поэтому скрипт находит общую сердцевину, расширяет маску по оттенку кожи и
восстанавливает только узкий участок пропа вдоль его оси:

1. находит общую часть кисти — пиксели, непрозрачные во всех изображениях;
2. удаляет остатки исходной кисти и аккуратно продолжает ствол под ней,
   чтобы после переноса не оставалась вторая «плавающая» рука;
3. складывает пропы в tools/weapon-layers: `<id>.png` — ствол, `_hand.png` — исходная открытая кисть.
   `tools/build-weapon-hands.py` использует её вместе с оригинальным кулаком,
   чтобы собрать отдельную кисть для каждого оружия.

Достроенная часть лежит внутри силуэта кисти: в кадре её закрывает сама
кисть, поэтому картинка совпадает с исходным файлом.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
WEAPONS = ROOT / 'public/characters/weapons'
OUT = ROOT / 'tools/weapon-layers'
SOURCE = OUT / '_source'
FRAME = (402, 600)

# Ищем участок оружия по обе стороны от удалённой кисти вдоль его оси.
REACH = 70
BRIDGE_RADIUS = 13
# Исходные изображения рисовали кисть в одном месте, но её пальцы и контур
# меняются от ствола к стволу. Общая для всех пикселей маска срезала только
# середину кисти, поэтому после переноса оставались вторые «плавающие» руки.
HAND_BOUNDS = (236, 276, 306, 368)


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


def source_hand_mask(pixels: np.ndarray, shared: np.ndarray) -> np.ndarray:
    """Убирает всю исходную кисть, а не только общие для артов пиксели.

    В небольшой зоне хвата кожа — единственный объект с таким оттенком.
    Локальный поиск не задевает дерево, кожу оружия и камуфляж в других местах;
    расширение маски захватывает и тёмный контур ладони.
    """
    r, g, b, alpha = (pixels[..., index].astype(np.int16) for index in range(4))
    skin = (
        (alpha > 24)
        & (r > 105)
        & (r - g > 16)
        & (g - b > 5)
        & (r - b > 32)
    )
    skin = np.asarray(
        Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    ) > 0
    shared_outline = np.asarray(
        Image.fromarray((shared * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11))
    ) > 0
    left, top, right, bottom = HAND_BOUNDS
    zone = np.zeros(shared.shape, dtype=bool)
    zone[top:bottom, left:right] = True
    return shared_outline | (skin & zone & (alpha > 8))


def skin_tone(color: np.ndarray) -> bool:
    r, g, b = (int(value) for value in color[:3])
    return r > 105 and r - g > 16 and g - b > 5 and r - b > 32


def bridge_under_hand(pixels: np.ndarray, visible: np.ndarray, gap: np.ndarray) -> np.ndarray:
    """Дорисовывает ствол в дырке под кистью, продолжая его вдоль оси.

    Восстанавливаем узкую сердцевину вдоль главной оси, не повторяя форму
    ладони. Для пикселя ищем видимый участок пропа в обе стороны; края с
    оттенком кожи пропускаем. Если данных мало, оставляем отверстие прозрачным.
    """
    height, width = visible.shape
    step_x, step_y = main_axis(visible)
    ys, xs = np.nonzero(visible)
    axis_x, axis_y = float(xs.mean()), float(ys.mean())
    color = pixels.astype(np.float32)
    out = pixels.copy()
    for y, x in zip(*np.nonzero(gap)):
        # Восстанавливаем только сердцевину ствола вдоль его оси. Если залить
        # всю маску ладони, текстура повторяет её силуэт и выглядит как вторая рука.
        distance_from_axis = abs((x - axis_x) * step_y - (y - axis_y) * step_x)
        if distance_from_axis > BRIDGE_RADIUS:
            continue
        ends = []
        for sign in (1, -1):
            for distance in range(1, REACH + 1):
                ny = int(round(y + sign * step_y * distance))
                nx = int(round(x + sign * step_x * distance))
                if not (0 <= ny < height and 0 <= nx < width):
                    break
                if visible[ny, nx]:
                    sample = color[ny, nx]
                    # Не протягиваем оттенок кожи из кисти в ствол: это и
                    # превращало восстановленную часть в лишние пальцы.
                    if skin_tone(sample):
                        continue
                    ends.append((distance, sample))
                    break
        if len(ends) == 2:
            (near, near_color), (far, far_color) = ends
            weight = far / (near + far)
            candidate = np.clip(
                near_color * weight + far_color * (1 - weight), 0, 255
            ).astype(np.uint8)
            if not skin_tone(candidate):
                out[y, x] = candidate
        elif len(ends) == 1 and not skin_tone(ends[0][1]):
            out[y, x] = ends[0][1]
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
        cut_hand = source_hand_mask(pixels, hand)
        visible = (pixels[..., 3] > 8) & ~cut_hand
        gap = cut_hand
        pixels[cut_hand, 3] = 0
        bridged = bridge_under_hand(pixels, visible, gap)
        restored += int(((bridged[..., 3] > 8) & ~visible).sum())
        Image.fromarray(bridged, 'RGBA').save(OUT / f'{name}.png')
    print(f'слои: {len(names)} стволов + кисть, достроено {restored} px под кистью → {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
