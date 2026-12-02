"""Pack the Magnific district exports, keeping actor feet on the same anchor in every frame."""
from pathlib import Path
import sys
import json
from PIL import Image, ImageOps, ImageFilter, ImageChops, ImageDraw

source = Path(sys.argv[1])
hero_only = '--hero-only' in sys.argv[2:]
city_only = '--city-only' in sys.argv[2:]
out = Path(__file__).resolve().parents[1] / 'public/community/quay'
out.mkdir(parents=True, exist_ok=True)
LANCZOS = Image.Resampling.LANCZOS

def save(im, name, quality=86):
    im.save(out / (name+'.webp'), 'WEBP', quality=quality, method=6)

def remove_checker(im):
    # Both sheets have a baked neutral checker. Keep clothing and warm skin tones.
    red,green,blue,_ = im.split()
    low = ImageChops.darker(red,ImageChops.darker(green,blue))
    high = ImageChops.lighter(red,ImageChops.lighter(green,blue))
    darkness = low.point(lambda value: max(0,min(255,round((224-value)*17))))
    pigment = ImageChops.subtract(high,low).point(lambda value:max(0,min(255,(value-13)*17)))
    im.putalpha(ImageChops.lighter(darkness,pigment))

def isolate_pet(im):
    # A neighboring horn crossed one source cell. Keep the centered silhouette and its antialiasing.
    mask=im.getchannel('A').point(lambda value:255 if value>75 else 0)
    mask.thumbnail((128,128),Image.Resampling.NEAREST)
    width,height=mask.size
    active={(x,y) for y in range(height) for x in range(width) if mask.getpixel((x,y))}
    largest=set()
    while active:
        point=active.pop()
        pixels={point}
        stack=[point]
        while stack:
            x,y=stack.pop()
            for neighbor in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                if neighbor in active:
                    active.remove(neighbor)
                    pixels.add(neighbor)
                    stack.append(neighbor)
        if len(pixels)>len(largest):
            largest=pixels
    supported=Image.new('L',mask.size)
    for point in largest:
        supported.putpixel(point,255)
    supported=supported.filter(ImageFilter.MaxFilter(5)).resize(im.size,Image.Resampling.NEAREST)
    im.putalpha(ImageChops.multiply(im.getchannel('A'),supported))
    return im.crop(im.getchannel('A').getbbox())

def split(name, columns, rows, row_edges=None):
    im = Image.open(source/(name+'.png')).convert('RGBA')
    if name in ('hero','hero-poses') and im.getchannel('A').getextrema() == (255,255):
        remove_checker(im)
    if name == 'city-pets' and im.getchannel('A').getextrema() == (255,255):
        # The source has a dark green-grey checker, saved in RGB.
        red,green,blue,_ = im.split()
        low=ImageChops.darker(red,ImageChops.darker(green,blue))
        high=ImageChops.lighter(red,ImageChops.lighter(green,blue))
        pigment=ImageChops.subtract(high,low).point(lambda value:max(0,min(255,(value-8)*23)))
        neutral=low.point(lambda value: min(255,(42-value)*21) if value<42 else max(0,min(255,(value-115)*19)))
        im.putalpha(ImageChops.lighter(pigment,neutral))
    if name == 'glasses':
        # This export has a neutral white studio spill behind the opaque, warm-toned actor.
        red, green, blue, alpha = im.split()
        darkest = ImageChops.darker(red, ImageChops.darker(green, blue))
        matte = darkest.point(lambda value: max(0, min(255, (225-value)*12)))
        im.putalpha(ImageChops.multiply(alpha, matte))
    edges = row_edges or [i*im.height//rows for i in range(rows+1)]
    for row in range(rows):
        for col in range(columns):
            cell = im.crop((col*im.width//columns,edges[row],(col+1)*im.width//columns,edges[row+1]))
            alpha = cell.getchannel('A')
            # The exports contain very faint backdrop spill; keep the antialiased contour around opaque art.
            solid = alpha.point(lambda a: 255 if a>148 else 0).filter(ImageFilter.MaxFilter(7))
            edge = alpha.point(lambda a:max(0,min(255,round((a-37)*255/207))))
            cell.putalpha(ImageChops.multiply(edge,solid))
            yield cell.crop(cell.getchannel('A').getbbox())

def pack_district():
    scene = Image.open(source/'quay.png').convert('RGB')
    save(scene.resize((2100,1400),LANCZOS), 'district', 88)
    save(scene.resize((1050,700),LANCZOS), 'district-mobile', 85)
    save(scene.resize((240,160),LANCZOS), 'chart', 78)
    geometry=Path(__file__).resolve().parents[1]/'src/community/quay/occlusion.json'
    foreground=scene.resize((1500,1000),LANCZOS).convert('RGBA')
    for prop in json.loads(geometry.read_text()):
        points=[(round(x*5/3),round(y*5/3)) for x,y in prop['points']]
        mask=Image.new('L',foreground.size,0)
        ImageDraw.Draw(mask).polygon(points,fill=255)
        patch=foreground.copy()
        patch.putalpha(mask)
        save(patch.crop(mask.getbbox()),'front-'+prop['id'],90)
    for actor in ('short','braid','glasses','veteran','lady','alchemist'):
        sheet = Image.new('RGBA',(192*4,192*2))
        frames = list(split(actor,4,2))
        scale = 176/max(frame.height for frame in frames)
        for i,frame in enumerate(frames):
            body=frame.resize((round(frame.width*scale),round(frame.height*scale)),LANCZOS)
            sheet.alpha_composite(body,(i%4*192+(192-body.width)//2,i//4*192+186-body.height))
        save(sheet,'actor-'+actor)
        face = frames[0].crop((0,0,frames[0].width,round(frames[0].height*.52)))
        save(ImageOps.contain(face,(162,170),LANCZOS),'face-'+actor)
    for name,cell in zip(('ledger','lens','tape','book','compass','rosette'),split('items',3,2)):
        save(ImageOps.contain(cell,(152,152),LANCZOS),'item-'+name)
    for name,cell in zip(('markets','momentum','portfolio'),split('guilds',3,1)):
        save(ImageOps.contain(cell,(328,420),LANCZOS),'guild-'+name)
    for i,cell in enumerate(split('pets',3,2)):
        save(ImageOps.contain(cell,(104,104),LANCZOS),'pet-'+('cat','owl','bull')[i%3]+('-walk' if i>=3 else '-idle'))
    for i,cell in enumerate(split('wear',4,2)):
        costume = ('canal','scholar','knight','commander')[i%4]
        facing = 'front' if i < 4 else 'back'
        save(ImageOps.contain(cell,(164,164),LANCZOS),'wear-'+costume+'-'+facing)
    # The original leaves extra space beneath the seated row. These are transparent gutters at source resolution.
    for i,cell in enumerate(split('poses',6,3,[0,366,811,1024])):
        character = ('short','braid','glasses','veteran','lady','alchemist')[i%6]
        pose = ('pickup','seated','sleeping')[i//6]
        save(ImageOps.contain(cell,(212,192),LANCZOS),'pose-'+character+'-'+pose)

if not hero_only and not city_only:
    pack_district()

if not city_only and (source/'hero.png').exists():
    frames = list(split('hero',4,3))
    for row,rank in enumerate(('rookie','scout','harbormaster')):
        sheet = Image.new('RGBA',(384,384))
        group = frames[row*4:(row+1)*4]
        scale = 168/max(frame.height for frame in group)
        for index,frame in enumerate(group):
            body=frame.resize((round(frame.width*scale),round(frame.height*scale)),LANCZOS)
            sheet.alpha_composite(body,(index%2*192+(192-body.width)//2,index//2*192+186-body.height))
        save(sheet,'actor-hero-'+rank)
        face=group[0].crop((0,0,group[0].width,round(group[0].height*.55)))
        save(ImageOps.contain(face,(162,170),LANCZOS),'face-hero-'+rank)

if not city_only and (source/'hero-poses.png').exists():
    for i,cell in enumerate(split('hero-poses',3,3)):
        rank=('rookie','scout','harbormaster')[i//3]
        pose=('pickup','seated','sleeping')[i%3]
        save(ImageOps.contain(cell,(212,192),LANCZOS),'pose-hero-'+rank+'-'+pose)

if not hero_only and (source/'market.png').exists():
    market=Image.open(source/'market.png').convert('RGB')
    for name,size,quality in (('market-district',(1800,1200),88),('market-mobile',(1050,700),85),('market-chart',(240,160),78)):
        save(market.resize(size,LANCZOS),name,quality)

if not hero_only and (source/'city-pets.png').exists():
    for i,cell in enumerate(split('city-pets',3,2)):
        name=('cat','owl','bull')[i%3]
        save(ImageOps.contain(isolate_pet(cell),(130,130),LANCZOS),'pet-'+name+'-form-'+str(i//3+1))
