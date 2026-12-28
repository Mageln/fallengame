#!/usr/bin/env python3
"""Split the character, outfits and clothing into full-frame PNG layers.

Body and clothing pieces keep the original 402×600 frame. The unarmed right
fist is restored from the original portrait; the left fist is its horizontal
mirror. Equipped weapons publish their complete artist-authored weapon-and-hand
composites. Clothing and suits use the same part names as the body.

Run from the repository root: python3 tools/split-character-parts.py
Requires Pillow and numpy; SVG clothing also uses node with @resvg/resvg-js.
"""
import json
import os
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/characters/parts'
BODY = ROOT / 'public/characters/survivor-no-right-hand.png'
BODY_FULL = ROOT / 'public/pers1.png'
CLOTHING = ROOT / 'public/characters/clothing'
RASTER = Path('/tmp/rast')
RIGHT_HAND_REGION = (220, 280, 320, 360)

# Порядок деталей тела снизу вверх. Правая кисть лежит отдельным DOM-слоем
# над чистым оружием и не входит в композит тела.
PART_ORDER = [
    'torso',
    'thigh_left', 'thigh_right', 'shin_left', 'shin_right', 'foot_left', 'foot_right',
    'upper_arm_left', 'forearm_left', 'hand_left',
    'upper_arm_right', 'forearm_right',
    'head',
]
ALL_PARTS = PART_ORDER
SUIT_BANDS = {'torso': (0, 345), 'legs': (345, 566), 'feet': (566, 600)}

# Вертикальные границы деталей правой руки.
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


def save(pixels, mask, name):
    layer = pixels.copy()
    layer[~mask] = [0, 0, 0, 0]
    Image.fromarray(layer, 'RGBA').save(OUT / f'{name}.png')


def original_right_hand(full_body, body_without_right_hand):
    """Extract the authored right fist from the full portrait by alpha diff."""
    full_pixels = np.array(full_body.convert('RGBA'))
    body_pixels = np.array(body_without_right_hand.convert('RGBA'))
    if full_pixels.shape != body_pixels.shape or full_pixels.shape[1::-1] != (402, 600):
        raise SystemExit('pers1.png and survivor-no-right-hand.png must both be 402×600')

    x0, y0, x1, y1 = RIGHT_HAND_REGION
    region = np.zeros(full_pixels.shape[:2], dtype=bool)
    region[y0:y1, x0:x1] = True
    changed = np.max(np.abs(full_pixels.astype(np.int16) - body_pixels.astype(np.int16)), axis=2) > 5
    changed &= full_pixels[..., 3] > 0
    if np.any(changed & ~region):
        raise SystemExit('unexpected differences outside the original right-hand region')
    if not changed.any():
        raise SystemExit('could not find the original right fist in pers1.png')

    hand_pixels = np.zeros_like(full_pixels)
    hand_pixels[changed] = full_pixels[changed]
    return Image.fromarray(hand_pixels, 'RGBA')


def row_center(image, y):
    """Mean x coordinate of the opaque pixels on one row."""
    xs = np.flatnonzero(np.asarray(image.getchannel('A'))[y] > 0)
    if not len(xs):
        raise SystemExit(f'cannot align the shared hand: empty wrist row {y}')
    return float(xs.mean())


def make_left_hand(right_hand, right_forearm, left_forearm):
    """Mirror the original right fist and attach it to the left wrist."""
    hand_bounds = right_hand.getchannel('A').getbbox()
    right_bounds = right_forearm.getchannel('A').getbbox()
    left_bounds = left_forearm.getchannel('A').getbbox()
    if hand_bounds is None or right_bounds is None or left_bounds is None:
        raise SystemExit('cannot align the shared hand: missing hand or forearm')
    if hand_bounds[1] != right_bounds[3]:
        raise SystemExit('the original right fist must start at the right wrist')

    hand = right_hand.crop(hand_bounds).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    flipped_alpha = np.asarray(hand.getchannel('A'))
    flipped_top_xs = np.flatnonzero(flipped_alpha[0] > 0)
    if not len(flipped_top_xs):
        raise SystemExit('cannot align the shared hand: empty mirrored wrist row')

    right_end_y = right_bounds[3] - 1
    left_end_y = left_bounds[3] - 1
    right_end_center = row_center(right_forearm, right_end_y)
    left_end_center = row_center(left_forearm, left_end_y)
    source_hand_center = row_center(right_hand, hand_bounds[1])
    # Preserve the hand-to-forearm offset from the source pose, reflected for
    # the left side; the left forearm ends one pixel higher than the right one.
    mirrored_hand_center = left_end_center - (source_hand_center - right_end_center)
    x = round(mirrored_hand_center - float(flipped_top_xs.mean()))
    # Overlap one pixel with the forearm to hide the hard cut at the wrist.
    y = left_bounds[3] - 1

    left_hand = Image.new('RGBA', right_hand.size, (0, 0, 0, 0))
    left_hand.alpha_composite(hand, (x, y))
    placed_bounds = left_hand.getchannel('A').getbbox()
    if placed_bounds is None or not np.array_equal(np.asarray(left_hand.crop(placed_bounds)), np.asarray(hand)):
        raise SystemExit('the mirrored left fist was clipped while aligning it to the wrist')
    return left_hand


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
    # Куртка закрывает плечи и предплечья; отдельная кисть остаётся поверх пропа.
    # Длинный рукав прикрывает стык у запястья.
    'body': ('torso', 'upper_arm_left', 'forearm_left',
             'upper_arm_right', 'forearm_right'),
    'legs': ('torso', 'thigh_left', 'thigh_right', 'shin_left', 'shin_right'),
    'feet': ('foot_left', 'foot_right'),
}

# Полный шлем/каска без чужого лица и шеи. Маска сохраняет всю каску:
# купол, боковые щитки и ремешок под подбородком, но вырезает кожу лица и ушей.
def headwear_mask(item, pixels):
    h, w = pixels.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    alpha = pixels[..., 3] > 8
    if item == 'mil_scout_head':
        # Каска с очками и полями заканчивается ровно над бровями.
        return alpha & (yy <= 42)

    r, g, b = (pixels[..., index].astype(np.int16) for index in range(3))
    skin = (r > 85) & (r - g > 32) & (g - b >= 8)
    shell = yy <= 33
    side = (yy >= 34) & (yy <= 63) & ((xx <= 158) | (xx >= 203)) & ~skin
    # Ремешки идут от щитков к чашке под подбородком; снаружи от них
    # остаются только пиксели каски, кожа ушей и лица отсекается по цвету.
    left_edge = 158 + np.maximum(0, yy - 55) * 0.42
    right_edge = 205 - np.maximum(0, yy - 55) * 0.42
    straps = (yy >= 56) & (yy <= 82) & ((xx <= left_edge) | (xx >= right_edge)) & ~skin
    chin_cup = (yy >= 83) & (yy <= 89) & (xx >= 158) & (xx <= 203) & ~skin
    return alpha & (shell | side | straps | chin_cup)


def headwear_vertical_shift(item):
    return 19 if item == 'mil_scout_head' else 18

HEADWEAR_ITEMS = frozenset({'mil_scout_head', 'mil_assault_head'})

# Верх купола магазинных касок упирается в y=0 исходного кадра 402×600 и
# срезан плоской линией. Достраиваем недостающую макушку по дуге окружности,
# используя чистую верхнюю полосу того же купола. clean_rows — сколько первых
# строк исходника содержат только материал купола (без очков/окантовки).
HEADWEAR_DOME_CLEAN_ROWS = {'mil_scout_head': 4, 'mil_assault_head': 8}


def headwear_dome_circle(pixels):
    """Подбирает радиус и глубину срезанного верха купола по ширине строк."""
    alpha = pixels[..., 3] > 8
    rows, widths = [], []
    for y in range(min(21, pixels.shape[0])):
        xs = np.nonzero(alpha[y])[0]
        if not len(xs):
            break
        rows.append(y)
        widths.append((xs[-1] - xs[0] + 1) / 2)
    if not rows or not alpha[0].any():
        return None
    ys = np.asarray(rows, dtype=float)
    ws = np.asarray(widths, dtype=float)
    best = None
    for radius in np.arange(30.0, 56.0, 0.5):
        for depth in np.arange(2.0, 20.0, 0.25):
            u = ys + depth
            model = radius * np.sqrt(np.clip(1.0 - ((u - radius) / radius) ** 2, 0.0, None))
            err = float(np.mean((model - ws) ** 2))
            if best is None or err < best[0]:
                best = (err, float(radius), float(depth))
    if best is None or best[0] > 1.5:
        return None
    return best[1], int(np.ceil(best[2]))


def unclip_headwear_dome(pixels, item):
    """Возвращает кадр, сдвинутый вниз на недостающую высоту купола, с достроенным верхом."""
    params = headwear_dome_circle(pixels)
    clean_rows = HEADWEAR_DOME_CLEAN_ROWS.get(item)
    if not params or not clean_rows:
        return pixels, 0
    radius, depth = params
    if depth <= 0:
        return pixels, 0

    source = pixels
    h, w = source.shape[:2]
    out = np.zeros_like(source)
    out[depth:] = source[:h - depth]

    def row_span(row):
        xs = np.nonzero(source[row, :, 3] > 8)[0]
        return int(xs[0]), int(xs[-1])

    spans = [row_span(row) for row in range(clean_rows)]
    centers = [(left + right + 1) / 2 for left, right in spans]
    cx = float(np.mean(centers))

    def sample_row(row_float, u):
        low = int(np.floor(row_float))
        high = low + 1
        frac = row_float - low
        low = min(max(low, 0), clean_rows - 1)
        high = min(max(high, 0), clean_rows - 1)
        total = np.zeros(4)
        for row, weight in ((low, 1.0 - frac), (high, frac)):
            left, right = spans[row]
            half = (right - left + 1) / 2
            center = (left + right + 1) / 2
            x = min(max(center + u * half - 0.5, left), right)
            x0 = int(np.floor(x))
            x1 = min(right, x0 + 1)
            fx = x - x0
            color = source[row, x0].astype(float) * (1.0 - fx) + source[row, x1].astype(float) * fx
            total += color * weight
        return total

    for y in range(depth):
        # У стыка с исходной строкой 0 берём её же текстуру, к макушке —
        # последнюю чистую строку купола, слегка растягивая материал по дуге.
        k = depth - 1 - y
        source_row = k * (clean_rows - 1) / max(1, depth - 1)
        depth_from_top = y + 0.5
        half = float(np.sqrt(max(0.0, radius ** 2 - (radius - depth_from_top) ** 2)))
        if half < 0.5:
            continue
        left = int(np.ceil(cx - half - 0.5 - 0.001))
        right = int(np.floor(cx + half - 0.5 + 0.001))
        for x in range(max(0, left), min(w, right + 1)):
            u = min(1.0, max(-1.0, (x + 0.5 - cx) / half))
            color = sample_row(source_row, u)
            if color[3] < 4:
                continue
            out[y, x] = np.clip(np.round(color), 0, 255).astype(np.uint8)
    return out, depth


# Магазинные карточки военной одежды нарисованы вместе с телом персонажа:
# вырезаем чужой подбородок/шею (открытый ворот) и кисти рук, чтобы одежда
# надевалась поверх базового тела, а не подменяла его детали.
GARMENT_NECK_OPENINGS = {
    'mil_scout_body': (
        (155, 100), (206, 100), (205, 110), (203, 120), (198, 130),
        (190, 136), (182, 138), (174, 135), (166, 127), (160, 116), (156, 108),
    ),
    'mil_assault_body': (
        (154, 100), (205, 100), (203, 107), (201, 114), (198, 121),
        (194, 127), (189, 131), (183, 134), (178, 134), (173, 131),
        (168, 126), (163, 119), (159, 111), (156, 105),
    ),
}
GARMENT_CENTER_X = 181


def opaque_runs(row):
    """Непрерывные отрезки непрозрачных пикселей в строке маски."""
    xs = np.nonzero(row)[0]
    if not len(xs):
        return []
    runs, start, prev = [], int(xs[0]), int(xs[0])
    for x in xs[1:]:
        x = int(x)
        if x > prev + 1:
            runs.append((start, prev))
            start = x
        prev = x
    runs.append((start, prev))
    return runs


def clean_military_garment(pixels, item):
    """Убирает из исходной картинки военной одежды чужие части тела."""
    cleaned = pixels.copy()
    h, w = cleaned.shape[:2]
    polygon = GARMENT_NECK_OPENINGS.get(item)
    if polygon:
        cut = Image.new('L', (w, h), 0)
        ImageDraw.Draw(cut).polygon(polygon, fill=255)
        cleaned[np.asarray(cut) > 0] = [0, 0, 0, 0]
        # Ниже линии рукавов оставляем только центральный торс: кисти и
        # предплечья магазинной карточки не должны попадать в слой одежды.
        for y in range(303, h):
            keep = next((run for run in opaque_runs(cleaned[y, :, 3])
                         if run[0] <= GARMENT_CENTER_X <= run[1]), None)
            row_mask = np.zeros(w, bool)
            if keep:
                row_mask[keep[0]:keep[1] + 1] = True
            cleaned[y, ~row_mask] = [0, 0, 0, 0]
    elif item.endswith('_legs'):
        # Брюки носятся отдельно от кистей: убираем руки по бокам карточки.
        for y in range(300, h):
            runs = opaque_runs(cleaned[y, :, 3])
            row_mask = np.zeros(w, bool)
            if y < 345:
                for a, b in runs:
                    if a <= GARMENT_CENTER_X <= b:
                        row_mask[a:b + 1] = True
            elif y < 355:
                for a, b in runs:
                    if b >= 109 and a <= 253:
                        row_mask[max(a, 109):min(b, 253) + 1] = True
            else:
                row_mask[:] = True
            cleaned[y, ~row_mask] = [0, 0, 0, 0]
    elif item.endswith('_feet'):
        # Одинокая точка за пределами силуэта на исходной карточке обуви.
        cleaned[:, 320:] = [0, 0, 0, 0]
    return cleaned


def save_clean_clothing(item, pixels):
    """Сохраняет чистую одежду в кадре и квадратное превью для магазина."""
    image = Image.fromarray(pixels, 'RGBA')
    image.save(OUT / f'clean_{item}.png')
    ys, xs = np.nonzero(pixels[..., 3] > 0)
    if not len(xs):
        return
    box = (max(0, int(xs.min()) - 8), max(0, int(ys.min()) - 8),
           min(pixels.shape[1], int(xs.max()) + 9), min(pixels.shape[0], int(ys.max()) + 9))
    crop = image.crop(box)
    size, margin = 256, 14
    scale = min((size - 2 * margin) / crop.width, (size - 2 * margin) / crop.height)
    resized = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))),
                          Image.Resampling.LANCZOS)
    preview = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    preview.alpha_composite(resized, ((size - resized.width) // 2, (size - resized.height) // 2))
    preview.save(OUT / f'shop_{item}.png')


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


def cuff_mask(pixels, forearm):
    """Манжета — нижняя часть правого рукава, а не всё, что попало в зону.

    Рукав кладётся поверх стыка с отдельной кистью, а само оружие остаётся
    чистым пропом под этими слоями.
    """
    return forearm & (pixels[..., 3] > 0)


def split_garment(pixels, item, bounds, cuts):
    """Режет предмет одежды по тем же деталям, что и тело. Пустые детали не создаются."""
    masks = part_masks(pixels[..., 3] if pixels[..., 3].max() else np.zeros(pixels.shape[:2]), bounds, cuts)
    pieces = {}
    slot = garment_slot(item)
    if slot == 'feet' and item.startswith('mil_'):
        # Высокие ботинки поднимаются выше стопы: цельный очищенный слой в кадре
        # закрывает голень и стыкуется с брюками, не возвращая чужие ступни.
        file_name = f'cloth_{item}_foot_left.png'
        Image.fromarray(pixels, 'RGBA').save(OUT / file_name)
        return {'foot_left': f'/characters/parts/{file_name}'}
    for name in SLOT_PARTS[slot]:
        mask = masks[name]
        mask = mask & (pixels[..., 3] > 0)
        if item.startswith('suit_') and name == 'hand_left':
            # The normalized body hand is drawn underneath the suit; leave its
            # silhouette transparent so the outfit cannot restore the old fist.
            shared_hand = np.asarray(Image.open(OUT / 'hand_left.png').getchannel('A')) > 0
            mask &= ~shared_hand
        if not mask.any():
            continue
        file_name = f'cloth_{item}_{name}.png'
        image = pixels.copy()
        image[~mask] = [0, 0, 0, 0]
        Image.fromarray(image, 'RGBA').save(OUT / file_name)
        pieces[name] = f'/characters/parts/{file_name}'
    # Манжета рукава правой руки кладётся поверх оружия и кисти, чтобы закрыть
    # стык рукава с отдельной рукой.
    if slot in ('body', 'all'):
        cuff = cuff_mask(pixels, masks['forearm_right'])
        if cuff.any():
            file_name = f'cloth_{item}_cuff.png'
            image = pixels.copy()
            image[~cuff] = [0, 0, 0, 0]
            Image.fromarray(image, 'RGBA').save(OUT / file_name)
            pieces['cuff'] = f'/characters/parts/{file_name}'
    return pieces


def split_headwear_overlay(pixels, item):
    """Extract the real shop helmet/cap while leaving its source face untouched."""
    mask = headwear_mask(item, pixels)
    extended, dome_depth = unclip_headwear_dome(pixels, item)
    if dome_depth:
        # Маска посчитана в исходных координатах; сдвигаем её вместе с кадром,
        # а достроенную макушку целиком оставляем как часть головного убора.
        extended_mask = np.zeros_like(mask)
        extended_mask[dome_depth:] = mask[:mask.shape[0] - dome_depth]
        extended_mask[:dome_depth] = extended[:dome_depth, :, 3] > 8
        mask = extended_mask
    masked_pixels = extended.copy()
    masked_pixels[~mask] = [0, 0, 0, 0]
    masked = Image.fromarray(masked_pixels, 'RGBA')
    overlay = Image.new('RGBA', (402, 600), (0, 0, 0, 0))
    overlay.alpha_composite(masked, (0, headwear_vertical_shift(item) - dome_depth))
    file_name = f'cloth_{item}_head.png'
    overlay.save(OUT / file_name)
    return {'head': f'/characters/parts/{file_name}'}, overlay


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

    # Проверяем исходное разбиение до замены левой кисти зеркальной копией.
    rebuilt = Image.new('RGBA', body.size, (0, 0, 0, 0))
    for name in PART_ORDER:
        rebuilt.alpha_composite(Image.open(OUT / f'{name}.png').convert('RGBA'))
    diff = np.abs(np.array(rebuilt).astype(int) - pixels.astype(int)).max(axis=2)
    assert diff[alpha > 0].max() == 0, 'исходные детали тела должны совпадать со спрайтом'

    # Правая кисть берётся из полного портрета, левая — её зеркальная копия,
    # подогнанная к запястью. Так обе кисти используют одну и ту же форму.
    full_body = Image.open(BODY_FULL).convert('RGBA')
    right_hand = original_right_hand(full_body, body)
    right_forearm = Image.open(OUT / 'forearm_right.png').convert('RGBA')
    left_forearm = Image.open(OUT / 'forearm_left.png').convert('RGBA')
    right_hand.save(OUT / 'hand_right.png')
    make_left_hand(right_hand, right_forearm, left_forearm).save(OUT / 'hand_left.png')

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
        if item in HEADWEAR_ITEMS:
            pieces, clean_overlay = split_headwear_overlay(item_pixels, item)
            if item.startswith('mil_'):
                save_clean_clothing(item, np.array(clean_overlay))
        elif item.startswith('mil_'):
            cleaned_pixels = clean_military_garment(item_pixels, item)
            save_clean_clothing(item, cleaned_pixels)
            pieces = split_garment(cleaned_pixels, item, bounds, cuts)
        else:
            pieces = split_garment(item_pixels, item, bounds, cuts)
        if pieces:
            clothing[item] = pieces

    # Legacy item ids reuse the matching original military PNG overlays.
    clothing['shop_helmet'] = {'head': '/characters/parts/cloth_mil_assault_head_head.png'}
    clothing['head_ranger'] = {'head': '/characters/parts/cloth_mil_scout_head_head.png'}

    manifest = {
        'source': '/characters/survivor-no-right-hand.png',
        'hand_source': '/pers1.png',
        'width': body.size[0],
        'height': body.size[1],
        'note': ('Детали лежат в координатах кадра 402×600. Правая кисть без оружия взята '
                 'из исходного портрета, левая — её зеркальная копия, привязанная к запястью. '
                 'Экипированное оружие использует цельный авторский спрайт с нарисованной кистью. '
                 'Одежда и костюмы используют те же имена деталей.'),
        'order': PART_ORDER,
        'parts': ALL_PARTS,
        'held_weapon_hand': None,
        'weapon_layer': 'Цельный авторский спрайт оружия вместе с кистью.',
        'suit_bands': {name: list(band) for name, band in SUIT_BANDS.items()},
        'joints': {
            'neck': [181, 112], 'shoulder_left': [186, 175], 'elbow_left': [184, 252], 'wrist_left': [180, 302],
            'shoulder_right': [200, 175], 'elbow_right': [262, 268], 'wrist_right': [258, 330],
            'hip_left': [146, 340], 'knee_left': [139, 452], 'ankle_left': [112, 560],
            'hip_right': [212, 340], 'knee_right': [208, 452], 'ankle_right': [252, 560],
        },
        'body': {name: f'/characters/parts/{name}.png' for name in ALL_PARTS},
        'suits': suits,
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
              + ''.join(f"  | '{p}'\n" for p in ALL_PARTS + ['cuff']).rstrip('\n') + ';\n\n'
              + ts_map('CLOTHING_PARTS', manifest['clothing']) + '\n'
              + ts_map('SUIT_PARTS', manifest['suits']))
    (ROOT / 'src/game/clothingParts.ts').write_text(module, encoding='utf-8')
    print('готово:', len(os.listdir(OUT)), 'файлов')


if __name__ == '__main__':
    main()
