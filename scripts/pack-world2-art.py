"""Pack the four original Magnific PNGs into client textures. See docs/world-2/art-bible.md."""
import argparse
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/community/world-2'
SIZE = 224
FILTER = Image.Resampling.LANCZOS
# Coordinates are measured on each 224px normalized body. Position is top-centre.
CAPE = [(112, 81, 69, 0), (111, 84, 71, -3), (111, 83, 70, -4),
        (109, 105, 72, 0), (88, 144, 65, 72), (105, 80, 67, 0)]


def cells(source, columns, rows):
    with Image.open(source) as raw:
        im = raw.convert('RGBA')
    # Generated transparent PNGs have a faint alpha halo. Preserve edge antialiasing.
    im.putalpha(im.getchannel('A').point(lambda a: 0 if a <= 15 else min(255, round((a - 15) * 255 / 237))))
    w, h = im.size
    for y in range(rows):
        for x in range(columns):
            cell = im.crop((x*w//columns, y*h//rows, (x+1)*w//columns, (y+1)*h//rows))
            yield cell.crop(cell.getchannel('A').getbbox())


def encode(image, name):
    image.save(OUT / (name + '.webp'), 'WEBP', quality=88, method=6)


def width_scaled(im, w):
    return im.resize((w, max(1, round(im.height * w / im.width))), FILTER)


def paint_cape(layer, source, anchor):
    x, y, width, angle = anchor
    fabric = width_scaled(source, width).rotate(angle, Image.Resampling.BICUBIC, expand=True)
    layer.alpha_composite(fabric, (round(x-fabric.width/2), y))


def build(directory):
    (OUT / 'looks').mkdir(parents=True, exist_ok=True)
    with Image.open(directory/'cover.png') as raw:
        cover = raw.convert('RGB')
    cover.thumbnail((1280, 620), FILTER)
    cover.save(OUT/'canal-panorama.webp', 'WEBP', quality=83, method=4)
    figures = list(cells(directory/'traveler.png', 3, 2))
    scenery = list(cells(directory/'nursery.png', 2, 2))
    cape, envelope, cat_idle, cat_walk = cells(directory/'kit.png', 2, 2)
    for name, asset, max_edge in zip(('gardener','greenhouse','champaca','bench','cape','seed-envelope','cat-idle','cat-walk'),
            [*scenery,cape,envelope,cat_idle,cat_walk], (240,384,288,256,144,160,112,112)):
        asset = asset.copy()
        asset.thumbnail((max_edge, max_edge), FILTER)
        encode(asset, name)

    bodies = Image.new('RGBA', (SIZE*6, SIZE))
    clothes = Image.new('RGBA', bodies.size)
    for i, figure in enumerate(figures):
        body = Image.new('RGBA', (SIZE, SIZE))
        sprite = figure.resize((round(figure.width*.435), round(figure.height*.435)), FILTER)
        body.alpha_composite(sprite, ((SIZE-sprite.width)//2, 217-sprite.height))
        cloth = Image.new('RGBA', body.size)
        paint_cape(cloth, cape, CAPE[i])
        bodies.alpha_composite(body, (i*SIZE, 0))
        clothes.alpha_composite(cloth, (i*SIZE, 0))
        if i in (0,3,4):
            pose = {0:'standing', 3:'seated', 4:'sleeping'}[i]
            encode(Image.alpha_composite(body, cloth), 'looks/short-'+pose)
    encode(bodies, 'traveler-frames')
    encode(clothes, 'cape-frames')

    # Legacy portrait, inventory and share-card consumers accept one URL. Render
    # their preview with the same PNG and anchors as the equipped layer at runtime.
    for character in ('braid','glasses','veteran','lady','alchemist'):
        for pose in ('standing','seated'):
            path = ROOT / f'public/community/costumes/{character}-traveler-{pose}.webp'
            with Image.open(path) as raw:
                base = raw.convert('RGBA')
            x0,y0,x1,y1 = base.getchannel('A').point(lambda a: 255 if a > 48 else 0).getbbox()
            h = y1-y0
            cape_width = round(h*(.46 if pose == 'seated' else .36))
            overlay = Image.new('RGBA', base.size)
            paint_cape(overlay, cape, ((x0+x1)/2, round(y0+h*.39), cape_width, 0))
            encode(overlay, f'looks/{character}-{pose}-cloth')
            encode(Image.alpha_composite(base, overlay), f'looks/{character}-{pose}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_directory', type=Path, help='Contains traveler.png, nursery.png, kit.png and cover.png')
    build(parser.parse_args().source_directory)
