#!/usr/bin/env python3
# Puts the game's own item pictures in art-source/items/ in place of
# poe2db's. poe2db serves each picture as a lossy WebP; the game's files hold
# the same picture at the same path (art-source/sources.json, which fetch-data
# writes), the same size, stored as it is drawn (a DDS of plain RGBA, not
# compressed). Each is saved as a lossless WebP under its id, so everything
# that reads art-source/ reads it as before (webp-size.mjs, looks.mjs,
# upscale-art.py).
#
# A unique's picture is the one the game links to its name (its unique stash
# tab's: game-files.mjs uniquePictures), where poe2db shows another (1.0:
# Rise of the Phoenix as a plain shield, Prism of Belief, Blackflame and
# Skysliver as art the game doesn't have; a listing's icon agreed with the
# game for Prism of Belief). That one may be another size: fetch-data, run
# again, reads each item's size from these files. Otherwise a picture stays
# poe2db's, and is named, when the game's is missing, isn't plain RGBA, or
# isn't the same size (1.0's unique flasks: the game draws them from a sheet
# of layers, which poe2db puts together). One that looks unlike poe2db's (its
# mean difference over the item's own pixels past DIFFER) is still put in,
# and named for a look: the game has new art poe2db hasn't caught up with
# (1.0: Redbeak, Bluetongue, Hinekora's Sight). The site's upscaled copies of
# each picture put in are deleted (public/items/ and its thumbnail folders),
# so scripts/upscale-art.py makes them again from it.
#
# Needs the game installed (POE2_DIR, or Steam's default folder: see
# scripts/game-files.mjs, which reads its files with Node). Run with the art
# venv, after fetch-data and before upscale-art.py:
#   .venv-art/bin/python scripts/game-art.py [--dry] [ids...]
# --dry only says what it would do.

import json
import os
import struct
import subprocess
import sys
import tempfile
from io import BytesIO

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, 'art-source', 'items')
SOURCES = os.path.join(ROOT, 'art-source', 'sources.json')
ITEMS = os.path.join(ROOT, 'src', 'data', 'items.json')
OUT_DIR = os.path.join(ROOT, 'public', 'items')
# DXGI formats of plain RGBA, 8 bits a channel: R8G8B8A8_UNORM, B8G8R8A8_UNORM.
RGBA, BGRA = 28, 87
# Past this mean difference (0 to 255, over the pixels either picture covers,
# colour weighted by coverage) the game's picture is named as unlike poe2db's.
DIFFER = 12


def game_path(src):
    """The game's path for a picture poe2db has at `src` (below Art/2DItems/)."""
    stem, ext = os.path.splitext(src)
    if ext != '.webp':
        raise ValueError(f'not a poe2db picture: {src}')
    return f'Art/2DItems/{stem}.dds'


def chosen(poe2db, linked, drawn_ways):
    """The game's file for a picture poe2db has at `poe2db` (a game path), given
    the game's pictures for the unique (`linked`, none for items with no stash
    tab: lineage gems, tablets, relics) and how many ways the item is drawn:
    poe2db's own where the game links it too, or has no link; the game's one
    link where poe2db shows something else; poe2db's again, and None as the
    second value, where the game links several and it is not among them (no
    telling which is meant). The second value says whether the game's link
    overrode poe2db's."""
    if not linked or poe2db.lower() in (p.lower() for p in linked):
        return poe2db, False
    if len(linked) == 1 and drawn_ways == 1:
        return linked[0], True
    return poe2db, None


def read_dds(data):
    """A DDS's first picture (its full size) as RGBA, or the reason it can't be read."""
    if data[:4] != b'DDS ':
        return None, 'not a DDS'
    height, width = struct.unpack_from('<II', data, 12)
    if data[84:88] != b'DX10':
        return None, f'stored as {data[84:88]!r}, not plain RGBA'
    fmt = struct.unpack_from('<I', data, 128)[0]
    if fmt not in (RGBA, BGRA):
        return None, f'stored as DXGI format {fmt}, not plain RGBA'
    px = np.frombuffer(data, dtype=np.uint8, count=width * height * 4, offset=148).reshape(height, width, 4)
    if fmt == BGRA:
        px = px[:, :, [2, 1, 0, 3]]
    return Image.fromarray(px.copy(), 'RGBA'), None


def difference(a, b):
    """The mean difference of two same-size RGBA pictures over the pixels either covers (colour weighted by coverage)."""
    x = np.asarray(a.convert('RGBA'), dtype=np.float32)
    y = np.asarray(b.convert('RGBA'), dtype=np.float32)
    xa, ya = x[..., 3:] / 255, y[..., 3:] / 255
    diff = np.concatenate([np.abs(x[..., :3] * xa - y[..., :3] * ya), np.abs(x[..., 3:] - y[..., 3:])], axis=-1)
    seen = (x[..., 3] > 0) | (y[..., 3] > 0)
    return float(diff[seen].mean()) if seen.any() else 0.0


def lossless(img):
    """`img` as a lossless WebP, its colour under transparent pixels kept as the game has it."""
    out = BytesIO()
    img.save(out, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    return out.getvalue()


def main(argv):
    dry = '--dry' in argv
    only = {a for a in argv if not a.startswith('--')}
    sources = json.load(open(SOURCES, encoding='utf-8'))
    ids = sorted(i for i in sources if not only or i in only)
    items = json.load(open(ITEMS, encoding='utf-8'))
    name = {}
    ways = {}
    for it in items:
        for i in [it['id']] + [v['id'] for v in it.get('variants', [])]:
            name[i] = it['name']
            ways[i] = 1 + len(it.get('variants', []))
    gamefiles = os.path.join(ROOT, 'scripts', 'game-files.mjs')
    with tempfile.TemporaryDirectory() as tmp:
        links = os.path.join(tmp, 'links.json')
        subprocess.run(['node', gamefiles, '--unique-pictures', links], check=True)
        linked = json.load(open(links, encoding='utf-8'))
        wanted, relinked, unsure = {}, [], []
        for i in ids:
            path, over = chosen(game_path(sources[i]), linked.get(name[i], []), ways[i])
            wanted[i] = path
            if over:
                relinked.append(f'{i} ({name[i]}): {game_path(sources[i])} on poe2db, {path} in the game')
            elif over is None:
                unsure.append(f'{i} ({name[i]}): {game_path(sources[i])} on poe2db, the game links {", ".join(linked[name[i]])}')
        listed = os.path.join(tmp, 'files.txt')
        with open(listed, 'w', encoding='utf-8') as f:
            f.write('\n'.join(sorted(set(wanted.values()))) + '\n')
        subprocess.run(['node', gamefiles, tmp, listed], check=True, stdout=subprocess.DEVNULL)
        put, same, kept, unlike, resized = [], 0, [], [], []
        for i in ids:
            file = os.path.join(tmp, wanted[i].replace('/', '@'))
            if not os.path.exists(file):
                kept.append(f'{i} ({wanted[i]}): not in the game files')
                continue
            img, why = read_dds(open(file, 'rb').read())
            if img is None:
                kept.append(f'{i} ({wanted[i]}): {why}')
                continue
            own = os.path.join(SRC_DIR, f'{i}.webp')
            before = Image.open(own)
            before.load()
            if before.size == img.size and np.array_equal(np.asarray(before.convert('RGBA')), np.asarray(img)):
                same += 1
                continue
            relink = wanted[i] != game_path(sources[i])
            if before.size != img.size:
                if not relink:
                    kept.append(f'{i} ({wanted[i]}): {img.size[0]} x {img.size[1]}, poe2db\'s {before.size[0]} x {before.size[1]}')
                    continue
                resized.append(f'{i} ({name[i]}): {before.size[0]} x {before.size[1]} to {img.size[0]} x {img.size[1]}')
            off = difference(img, before.resize(img.size, Image.LANCZOS)) if relink else difference(img, before)
            if off > DIFFER and not relink:
                unlike.append((off, i, wanted[i]))
            put.append((i, off))
            if not dry:
                with open(own, 'wb') as f:
                    f.write(lossless(img))
                for dirpath, _, files in os.walk(OUT_DIR):
                    if f'{i}.avif' in files:
                        os.remove(os.path.join(dirpath, f'{i}.avif'))
    offs = sorted(o for _, o in put)
    print(f'{"Would put" if dry else "Put"} the game\'s picture in for {len(put)} of {len(ids)}; {same} were the game\'s already.')
    if offs:
        print(f'Mean difference from poe2db\'s: median {offs[len(offs) // 2]:.1f}, largest {offs[-1]:.1f} (of 255).')
    if unlike:
        print(f'Unlike poe2db\'s (past {DIFFER}), look at them:')
        for off, i, p in sorted(unlike, reverse=True):
            print(f'  {i} ({p}): {off:.1f}')
    if relinked:
        print(f'The game\'s own picture where poe2db shows another, for {len(relinked)}:')
        for r in relinked:
            print(f'  {r}')
    if unsure:
        print(f'poe2db\'s picture isn\'t one the game links, and the game links several: kept poe2db\'s for {len(unsure)}:')
        for u in unsure:
            print(f'  {u}')
    if kept:
        print(f'Kept poe2db\'s for {len(kept)}:')
        for k in kept:
            print(f'  {k}')
    if put and not dry:
        print('Their upscaled copies are deleted: run scripts/upscale-art.py to make them again.')
    if resized:
        print(f'{"Would change" if dry else "Changed"} the size of {len(resized)}: run npm run fetch-data again, which reads each item\'s size from these files.')
        for r in resized:
            print(f'  {r}')


if __name__ == '__main__':
    main(sys.argv[1:])
