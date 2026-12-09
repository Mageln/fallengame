"""Ставит нарисованную в файле оружия кисть на запястье персонажа.

В каждом PNG оружия есть своя кисть, но нарисована она в разных местах:
у части стволов кулак уезжает вверх или в сторону, и при надевании оружие
висит рядом с рукой, а срез запястья остаётся открытым. Скрипт находит кулак
по кожным пикселям и сдвигает файл целиком так, чтобы верх кисти совпал с
запястьем правой руки персонажа (anchor). Оружие едет вместе с кистью.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
WEAPONS = ROOT / 'public/characters/weapons'

# Запястье правой руки персонажа: срез детали forearm_right и её центр.
ARM_TOP = 302
ARM_CENTER_X = 273.0
MIN_BLOB = 300


def skin(a):
    r, g, b, al = (a[..., i].astype(int) for i in range(4))
    return (al > 60) & (r > 95) & (r - g > 13) & (g - b > 4) & (r - b > 26)


def hand_top_center(a):
    """Верхняя точка и центр крупнейшего скопления кожи — это кулак."""
    mask = skin(a)
    h, w = mask.shape
    seen = np.zeros_like(mask)
    best = None
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            cells = []
            while q:
                cy, cx = q.popleft()
                cells.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(cells) >= MIN_BLOB and (best is None or len(cells) > best[0]):
                best = (len(cells), cells)
    if best is None:
        return None
    top = min(c[0] for c in best[1])
    row = [c[1] for c in best[1] if c[0] <= top + 2]
    return top, (min(row) + max(row)) / 2


def main():
    report = []
    for path in sorted(WEAPONS.glob('*.png')):
        a = np.array(Image.open(path).convert('RGBA'))
        found = hand_top_center(a)
        if found is None:
            report.append((path.stem, 'кисть не найдена', 0, 0))
            continue
        top, cx = found
        dx = int(round(ARM_CENTER_X - cx))
        dy = ARM_TOP - top
        if dx == 0 and dy == 0:
            report.append((path.stem, 'совпадает', 0, 0))
            continue
        moved = np.zeros_like(a)
        h, w = a.shape[:2]
        xs = slice(max(0, dx), min(w, w + dx))
        ys = slice(max(0, dy), min(h, h + dy))
        src_x = slice(max(0, -dx), min(w, w - dx))
        src_y = slice(max(0, -dy), min(h, h - dy))
        moved[ys, xs] = a[src_y, src_x]
        Image.fromarray(moved, 'RGBA').save(path)
        report.append((path.stem, 'сдвинуто', dx, dy))
    for name, status, dx, dy in report:
        print(f'{name:18s} {status:14s} dx={dx:+3d} dy={dy:+3d}')


if __name__ == '__main__':
    main()
