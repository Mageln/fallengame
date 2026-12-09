#!/usr/bin/env python3
"""Детали персонажа, костюмов, одежды и кисти под каждое оружие.

Как режется:
- тело делится по суставам; у руки с оружием три части — плечо, предплечье и кисть,
  поэтому при смене оружия меняется только кисть;
- одежда и костюмы получают те же имена деталей, что и тело, поэтому рукав, перчатка
  и наплечник меняются вместе с рукой;
- все файлы в координатах кадра 402×600, сборка деталей совпадает с исходниками.

Запуск из корня репозитория: python3 tools/split-character-parts.py
Нужны Pillow с numpy; для SVG-одежды — node с @resvg/resvg-js.
"""
import json
import os
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/characters/parts'
BODY = ROOT / 'public/characters/survivor-no-right-hand.png'
BODY_FULL = ROOT / 'public/pers1.png'
CLOTHING = ROOT / 'public/characters/clothing'
WEAPONS = ROOT / 'public/characters/weapons'
RASTER = Path('/tmp/rast')

# Порядок отрисовки снизу вверх. Кисть правой руки сюда не входит: она приходит
# из файла оружия и рисуется поверх рукава.
PART_ORDER = [
    'torso',
    'thigh_left', 'thigh_right', 'shin_left', 'shin_right', 'foot_left', 'foot_right',
    'upper_arm_left', 'forearm_left', 'hand_left',
    'upper_arm_right', 'forearm_right',
    'head',
]
ALL_PARTS = PART_ORDER + ['hand_right']
SUIT_BANDS = {'torso': (0, 345), 'legs': (345, 566), 'feet': (566, 600)}

# Вертикальные границы деталей руки с оружием.
ARM_BANDS = {'upper_arm_right': (126, 268), 'forearm_right': (258, 366)}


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


def part_masks(alpha, bounds=None, cuts=None):
    """Маски деталей по силуэту: один и тот же набор для тела, одежды и костюмов."""
    h, w = alpha.shape
    tl, tr = bounds if bounds else torso_bounds(alpha)
    cuts = cuts if cuts else leg_cuts(alpha)
    yy = np.arange(h)[:, None]
    xx = np.arange(w)[None, :]
    a = np.array([tl.get(y, 0) for y in range(h)])[:, None]
    t = np.array([tr.get(y, w - 1) for y in range(h)])[:, None]
    side = xx <= np.array([cuts.get(y, 181) for y in range(h)])[:, None]
    masks = {
        'head': yy < 117,
        'torso': (yy >= 108) & (yy < 346) & (xx >= a) & (xx <= t),
        'upper_arm_left': (yy >= 126) & (yy < 258) & (xx < a),
        'forearm_left': (yy >= 246) & (yy < 306) & (xx < a),
        'hand_left': (yy >= 300) & (xx < a),
        'upper_arm_right': (yy >= ARM_BANDS['upper_arm_right'][0]) & (yy < ARM_BANDS['upper_arm_right'][1]) & (xx > t),
        'forearm_right': (yy >= ARM_BANDS['forearm_right'][0]) & (yy < ARM_BANDS['forearm_right'][1]) & (xx > t),
        'hand_right': np.zeros((h, w), bool),
        'thigh_left': (yy >= 330) & (yy < 458) & side,
        'thigh_right': (yy >= 330) & (yy < 458) & ~side,
        'shin_left': (yy >= 446) & (yy < 570) & side,
        'shin_right': (yy >= 446) & (yy < 570) & ~side,
        'foot_left': (yy >= 552) & side,
        'foot_right': (yy >= 552) & ~side,
    }
    taken = np.zeros((h, w), bool)
    for name in PART_ORDER:
        mask = masks[name] & ~taken
        taken |= mask
        masks[name] = mask
    rest = (alpha > 0) & ~taken
    while rest.any():
        progressed = False
        for name in PART_ORDER[:-1]:
            grown = np.array(Image.fromarray((masks[name] * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3))) > 0
            add = grown & rest
            if add.any():
                masks[name] |= add
                rest &= ~add
                progressed = True
        if not progressed:
            break
    return masks


def hand_mask(pixels):
    """Кисть в файле оружия: кожа плюс тёмный контур вокруг неё, без ствола и мусора."""
    from collections import deque

    h, w = pixels.shape[:2]
    box = np.zeros((h, w), bool)
    box[288:396, 244:302] = True
    seed = skin_mask(pixels) & box
    # Замыкаем контур: тени между пальцами темнее кожи и не проходят по цвету,
    # поэтому дырки внутри силуэта закрываем морфологией.
    closed = np.array(Image.fromarray((seed * 255).astype('uint8'))
                      .filter(ImageFilter.MaxFilter(9))
                      .filter(ImageFilter.MinFilter(7))) > 127
    closed &= box & (pixels[..., 3] > 60)

    # Убираем мелкие островки — это брызги краски над кистью.
    seen = np.zeros((h, w), bool)
    for y in range(288, 396):
        for x in range(244, 302):
            if not closed[y, x] or seen[y, x]:
                continue
            queue, cells = deque([(y, x)]), []
            seen[y, x] = True
            while queue:
                cy, cx = queue.popleft()
                cells.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and closed[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        queue.append((ny, nx))
            if len(cells) < 120:
                for cy, cx in cells:
                    closed[cy, cx] = False
    return closed


def skin_mask(pixels, amin=60):
    r, g, b, al = (pixels[..., i].astype(int) for i in range(4))
    return (al > amin) & (r > 105) & (r - g > 16) & (g - b > 5) & (r - b > 32)


def save(pixels, mask, name):
    layer = pixels.copy()
    layer[~mask] = [0, 0, 0, 0]
    Image.fromarray(layer, 'RGBA').save(OUT / f'{name}.png')


def raster_svg_clothing():
    """SVG-одежду нельзя нарезать вектором — сначала рендерим в PNG."""
    RASTER.mkdir(parents=True, exist_ok=True)
    files = sorted(p.name for p in CLOTHING.glob('*.svg'))
    script = f"""
const fs=require('fs'), path=require('path');
const {{Resvg}}=require('@resvg/resvg-js');
for (const f of {json.dumps(files)}) {{
  const svg=fs.readFileSync(path.join('{CLOTHING}', f), 'utf8');
  const png=new Resvg(svg, {{fitTo:{{mode:'width',value:402}}}}).render().asPng();
  fs.writeFileSync(path.join('{RASTER}', f.replace('.svg','.png')), png);
}}
"""
    subprocess.run(['node', '-e', script], check=True, cwd=ROOT)
    return [f.replace('.svg', '') for f in files]


SLOT_PARTS = {
    'all': tuple(ALL_PARTS),
    'head': ('head',),
    # Куртка закрывает и плечи, и кисти: руки у персонажа открыты.
    'body': ('torso', 'upper_arm_left', 'forearm_left', 'hand_left',
             'upper_arm_right', 'forearm_right', 'hand_right'),
    'legs': ('torso', 'thigh_left', 'thigh_right', 'shin_left', 'shin_right'),
    'feet': ('foot_left', 'foot_right'),
}


def garment_slot(item):
    """Слот предмета по его id: одежда красит только свои детали (штаны не трогают кисти)."""
    if item.startswith('suit_'):
        return 'all'
    if item.startswith('head_') or item in ('shop_cap', 'shop_helmet') or item.endswith('_head'):
        return 'head'
    if item.startswith('body_') or item in ('shop_jacket', 'shop_armor') or item.endswith('_body'):
        return 'body'
    if item.startswith('legs_') or item in ('shop_pants',) or item.endswith('_legs'):
        return 'legs'
    if item.startswith('feet_') or item in ('shop_boots',) or item.endswith('_feet'):
        return 'feet'
    return 'body'


def split_garment(pixels, item, bounds, cuts):
    """Режет предмет одежды по тем же деталям, что и тело. Пустые детали не создаются."""
    masks = part_masks(pixels[..., 3] if pixels[..., 3].max() else np.zeros(pixels.shape[:2]), bounds, cuts)
    pieces = {}
    for name in SLOT_PARTS[garment_slot(item)]:
        mask = masks[name] & (pixels[..., 3] > 0)
        if not mask.any():
            continue
        file_name = f'cloth_{item}_{name}.png'
        image = pixels.copy()
        image[~mask] = [0, 0, 0, 0]
        Image.fromarray(image, 'RGBA').save(OUT / file_name)
        pieces[name] = f'/characters/parts/{file_name}'
    return pieces


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    body = Image.open(BODY).convert('RGBA')
    pixels = np.array(body)
    alpha = pixels[..., 3]
    bounds = torso_bounds(alpha)
    cuts = leg_cuts(alpha)
    masks = part_masks(alpha, bounds, cuts)

    # Кисть левой руки — отдельная деталь (та же кожа, что и у тела).
    for name in PART_ORDER:
        save(pixels, masks[name], name)

    # Правая кисть: у тела её нет (культя), берём кисть персонажа из pers1.
    full = np.array(Image.open(BODY_FULL).convert('RGBA'))
    box = np.zeros(full.shape[:2], bool)
    box[286:352, 238:292] = True
    fist = skin_mask(full) & box
    save(full, fist, 'hand_right')

    # Рука под каждое оружие: кисть из файла оружия становится отдельной деталью.
    arms = {}
    for path in sorted(WEAPONS.glob('*.png')):
        weapon_id = path.stem
        weapon_pixels = np.array(Image.open(path).convert('RGBA'))
        hand = hand_mask(weapon_pixels)
        # Верх кисти в файле обрезан ровно — растворяем его в рукаве, иначе виден шов.
        rows = np.nonzero(hand.any(axis=1))[0]
        top = int(rows.min()) if len(rows) else 0
        feather = np.ones(hand.shape[0], np.float32)
        for offset in range(5):
            feather[top + offset] = 0.25 + 0.15 * offset
        layer = weapon_pixels.copy()
        layer[~hand] = [0, 0, 0, 0]
        layer[..., 3] = (layer[..., 3] * feather[:, None]).astype('uint8')
        Image.fromarray(layer, 'RGBA').save(OUT / f'weapon_{weapon_id}_hand_right.png')
        arms[weapon_id] = {
            'hand': f'/characters/parts/weapon_{weapon_id}_hand_right.png',
            'has_hand': bool(hand.sum() > 120),
        }

    # Костюмы: цельный арт режется теми же деталями, что и тело.
    suits = {}
    for suit in ('suit_oni', 'suit_fire'):
        suit_pixels = np.array(Image.open(CLOTHING / f'{suit}.png').convert('RGBA'))
        suits[suit] = split_garment(suit_pixels, suit, bounds, cuts)

    # Обычная одежда: SVG растрируем, PNG берём как есть.
    clothing = {}
    for item in raster_svg_clothing():
        item_pixels = np.array(Image.open(RASTER / f'{item}.png').convert('RGBA'))
        if item_pixels[..., 3].max() == 0:
            continue
        pieces = split_garment(item_pixels, item, bounds, cuts)
        if pieces:
            clothing[item] = pieces
    for path in sorted(CLOTHING.glob('*.png')):
        item = path.stem
        if item.startswith('suit_'):
            continue
        item_pixels = np.array(Image.open(path).convert('RGBA'))
        pieces = split_garment(item_pixels, item, bounds, cuts)
        if pieces:
            clothing[item] = pieces

    # Контроль: детали тела обязаны складываться в исходный спрайт.
    rebuilt = Image.new('RGBA', body.size, (0, 0, 0, 0))
    for name in PART_ORDER:
        rebuilt.alpha_composite(Image.open(OUT / f'{name}.png').convert('RGBA'))
    diff = np.abs(np.array(rebuilt).astype(int) - pixels.astype(int)).max(axis=2)
    assert diff[alpha > 0].max() == 0, 'сборка деталей тела должна совпадать со спрайтом'

    manifest = {
        'source': '/characters/survivor-no-right-hand.png',
        'width': body.size[0],
        'height': body.size[1],
        'note': ('Детали в координатах кадра 402×600. У руки с оружием три части: плечо, '
                 'предплечье и кисть; кисть своя у каждого оружия. Одежда и костюмы носят '
                 'те же имена деталей, поэтому меняются вместе с рукой.'),
        'order': PART_ORDER,
        'parts': ALL_PARTS,
        'suit_bands': {name: list(band) for name, band in SUIT_BANDS.items()},
        'joints': {
            'neck': [181, 112], 'shoulder_left': [186, 175], 'elbow_left': [184, 252], 'wrist_left': [180, 302],
            'shoulder_right': [200, 175], 'elbow_right': [262, 268], 'wrist_right': [258, 330],
            'hip_left': [146, 340], 'knee_left': [139, 452], 'ankle_left': [112, 560],
            'hip_right': [212, 340], 'knee_right': [208, 452], 'ankle_right': [252, 560],
        },
        'body': {name: f'/characters/parts/{name}.png' for name in ALL_PARTS},
        'suits': suits,
        'weapons': arms,
        'clothing': clothing,
    }
    (OUT / 'parts.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')

    def ts_map(name, data):
        rows = ''.join(f"  '{k}': {json.dumps(sorted(v) if isinstance(v, dict) else list(v))},\n" for k, v in sorted(data.items()))
        return f"export const {name}: Record<string, readonly GarmentPart[]> = {{\n{rows}}};\n"

    module = ('// Файл сгенерирован tools/split-character-parts.py — править вручную не нужно.\n'
              '// Какие детали тела красит предмет одежды и из каких деталей состоит костюм.\n'
              '// Детали совпадают с деталями тела, поэтому одежда меняется вместе с рукой.\n\n'
              'export type GarmentPart =\n'
              + ''.join(f"  | '{p}'\n" for p in ALL_PARTS).rstrip('\n') + ';\n\n'
              + ts_map('CLOTHING_PARTS', manifest['clothing']) + '\n'
              + ts_map('SUIT_PARTS', manifest['suits']))
    (ROOT / 'src/game/clothingParts.ts').write_text(module, encoding='utf-8')
    print('готово:', len(os.listdir(OUT)), 'файлов')


if __name__ == '__main__':
    main()
