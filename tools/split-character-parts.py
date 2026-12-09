#!/usr/bin/env python3
"""Нарезка модельки персонажа и костюмов на отдельные детали.

Скрипт одноразовый: читает один спрайт 402×600 и раскладывает его на слои
в public/characters/parts. Слои используют общие координаты кадра, поэтому
сборка всех деталей совпадает с исходником пиксель в пиксель.

Запуск из корня репозитория:  python3 tools/split-character-parts.py
Нужен Pillow с numpy.
"""
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/characters/parts'
BODY = ROOT / 'public/characters/survivor-no-right-hand.png'
SUITS = ('suit_oni', 'suit_fire')

ORDER = [
    'torso', 'thigh_left', 'thigh_right', 'shin_left', 'shin_right',
    'foot_left', 'foot_right', 'upper_arm_left', 'forearm_hand_left',
    'upper_arm_right', 'head',
]
# Полосы костюма: цельный арт делится по границам одежды, а не по суставам.
SUIT_BANDS = {'torso': (0, 345), 'legs': (345, 566), 'feet': (566, 600)}


def segments(row):
    xs = np.nonzero(row)[0]
    if not len(xs):
        return []
    out, start, prev = [], xs[0], xs[0]
    for x in xs[1:]:
        if x > prev + 1:
            out.append((int(start), int(prev)))
            start = x
        prev = x
    out.append((int(start), int(prev)))
    return [s for s in out if s[1] - s[0] > 4]


def torso_bounds(alpha):
    """Границы торса по строкам: где заканчивается тень руки и начинается корпус."""
    h, w = alpha.shape
    left, right = {}, {}
    for y in range(120, 350):
        segs = segments(alpha[y])
        centre = [s for s in segs if s[0] <= 181 <= s[1]]
        if len(segs) >= 2 and centre:
            c = centre[0]
            side_l = [s for s in segs if s[1] < c[0]]
            side_r = [s for s in segs if s[0] > c[1]]
            if side_l:
                left[y] = c[0]
            if side_r:
                right[y] = c[1]
    for book in (left, right):
        known = sorted(book)
        for y in range(120, 350):
            if y in book:
                continue
            prev = [k for k in known if k < y]
            nxt = [k for k in known if k > y]
            if prev and nxt and nxt[0] - prev[-1] < 24:
                book[y] = int((book[prev[-1]] + book[nxt[0]]) / 2)
    return left, right


def leg_cuts(alpha):
    cuts = {}
    for y in range(300, alpha.shape[0]):
        segs = segments(alpha[y])
        if segs:
            cuts[y] = int((segs[0][1] + segs[-1][0]) / 2) if len(segs) >= 2 else int(sum(segs[0]) / 2)
    known = sorted(cuts)
    for y in range(300, alpha.shape[0]):
        if y in cuts:
            continue
        prev = [k for k in known if k < y]
        nxt = [k for k in known if k > y]
        if prev and nxt:
            cuts[y] = int((cuts[prev[-1]] + cuts[nxt[0]]) / 2)
        elif prev:
            cuts[y] = cuts[prev[-1]]
        elif nxt:
            cuts[y] = cuts[nxt[0]]
    return cuts


def body_parts(alpha):
    h, w = alpha.shape
    tl, tr = torso_bounds(alpha)
    cuts = leg_cuts(alpha)
    yy = np.arange(h)[:, None]
    xx = np.arange(w)[None, :]
    a = np.array([tl.get(y, 0) for y in range(h)])[:, None]
    t = np.array([tr.get(y, w - 1) for y in range(h)])[:, None]
    side = xx <= np.array([cuts.get(y, 181) for y in range(h)])[:, None]
    masks = {
        'head': yy < 117,
        'torso': (yy >= 108) & (yy < 346) & (xx >= a) & (xx <= t),
        'upper_arm_left': (yy >= 126) & (yy < 258) & (xx < a),
        'forearm_hand_left': (yy >= 246) & (yy < 354) & (xx < a),
        'upper_arm_right': (yy >= 126) & (yy < 354) & (xx > t),
        'thigh_left': (yy >= 330) & (yy < 458) & side,
        'thigh_right': (yy >= 330) & (yy < 458) & ~side,
        'shin_left': (yy >= 446) & (yy < 570) & side,
        'shin_right': (yy >= 446) & (yy < 570) & ~side,
        'foot_left': (yy >= 552) & side,
        'foot_right': (yy >= 552) & ~side,
    }
    # Каждый пиксель отдаём ровно одному слою: сначала нижние по порядку отрисовки.
    taken = np.zeros((h, w), bool)
    for name in ORDER:
        mask = masks[name] & ~taken
        taken |= mask
        masks[name] = mask
    rest = (alpha > 0) & ~taken
    # Щели на стыках добираем расширением соседних слоёв — без дыр в сборке.
    while rest.any():
        progressed = False
        for name in ORDER[:-1]:
            grown = np.array(Image.fromarray((masks[name] * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0
            add = grown & rest
            if add.any():
                masks[name] |= add
                rest &= ~add
                progressed = True
        if not progressed:
            break
    return masks


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    body = Image.open(BODY).convert('RGBA')
    pixels = np.array(body)
    alpha = pixels[..., 3]
    masks = body_parts(alpha)
    for name in ORDER:
        layer = pixels.copy()
        layer[~masks[name]] = [0, 0, 0, 0]
        Image.fromarray(layer, 'RGBA').save(OUT / f'{name}.png')

    rebuilt = Image.new('RGBA', body.size, (0, 0, 0, 0))
    for name in ORDER:
        rebuilt.alpha_composite(Image.open(OUT / f'{name}.png').convert('RGBA'))
    # Под полностью прозрачными пикселями в исходнике лежит мусорный RGB — его не сравниваем.
    diff = np.abs(np.array(rebuilt).astype(int) - pixels.astype(int)).max(axis=2)
    visible = alpha > 0
    assert diff[visible].max() == 0, 'сборка деталей должна совпадать со спрайтом'
    assert np.array_equal(np.array(rebuilt)[..., 3], alpha), 'альфа тоже должна совпасть'

    for suit in SUITS:
        suit_pixels = np.array(Image.open(ROOT / f'public/characters/clothing/{suit}.png').convert('RGBA'))
        for name, (top, bottom) in SUIT_BANDS.items():
            band = suit_pixels.copy()
            band[:top] = [0, 0, 0, 0]
            band[bottom:] = [0, 0, 0, 0]
            Image.fromarray(band, 'RGBA').save(OUT / f'{suit}_{name}.png')

    manifest = {
        'source': '/characters/survivor-no-right-hand.png',
        'width': body.size[0],
        'height': body.size[1],
        'note': 'Детали тела вырезаны из одного спрайта по суставам; костюмы — по границам одежды.',
        'order': ORDER,
        'joints': {
            'neck': [181, 112], 'shoulder_left': [186, 175], 'elbow_left': [184, 252], 'wrist_left': [180, 322],
            'shoulder_right': [200, 175], 'stump_right': [277, 310],
            'hip_left': [146, 340], 'knee_left': [139, 452], 'ankle_left': [112, 560],
            'hip_right': [212, 340], 'knee_right': [208, 452], 'ankle_right': [252, 560],
        },
        'body': {name: f'/characters/parts/{name}.png' for name in ORDER},
        'suits': {suit: {name: f'/characters/parts/{suit}_{name}.png' for name in SUIT_BANDS} for suit in SUITS},
        'suit_bands': {name: list(band) for name, band in SUIT_BANDS.items()},
    }
    (OUT / 'parts.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('готово:', len(os.listdir(OUT)), 'файлов в', OUT.relative_to(ROOT))


if __name__ == '__main__':
    main()
