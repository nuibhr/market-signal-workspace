# NUGAOM WORLD 2.0 · Art Bible

## ลานน้ำพุและเรือนเพาะเมล็ด

เมืองหลังตลาดปิดเป็นสถานที่พบเพื่อน กระดาษจดเล่มเล็ก ผ้าคลุมไหล่ และเมล็ดทองแดงเป็นสัญลักษณ์ของคนที่กลับมาดูแลสิ่งเดิมทุกวัน ป้าบัวเป็นคนสวนประจำลาน เธอจำผู้เล่นที่ช่วยเก็บเมล็ดได้ เรื่องราวใช้จังหวะเดินทางจากเรือนเพาะเมล็ดไปที่ม้านั่งและกลับมาพบป้าบัว

## Style key

- Use the existing day map and short-haired traveler as the references in Magnific. Warm illustrated 2.5D, three-quarter orthographic town, readable proportions with a large head, fine umber contours, soft painted textures. Original Thai canal-town details, paper seed packets, brass clasps, teak, canvas awnings.
- Light comes from upper left. A cool indigo night grade and warm lantern pools share the exact daytime footprint. Render contact shadows beneath actors in the engine so dressing, moving and sleeping keep a single ground contact.
- River teal #28786f, herb green #647348, warm linen #f6e6bf, copper #b77846, ink #302d32. Use cream against dark green for interface text. Silhouettes distinguish actor, prop and collectible at thumbnail size.
- Actor faces camera-right, mirrors for left. One head, one pair of hands, two boots. Keep eyes, short swept hair, proportions and material colors across poses. The linen base and teal shoulder cape are independent art. Hat, hand item and pet keep their existing slots.
- Animate a walk with alternating footsteps. Keep idle, seated, sleeping and greeting as specific readable poses. Foot pivot is bottom center, preserve clear margins, align frame pivots, and pad rather than stretch each drawing. Leave scenery, ground, labels and grid lines out of alpha sprites.
- For maps and buildings respect the existing world coordinates, map perspective, scale and camera. Use a detachable greenhouse, tree, bench and gardener beside the existing routes. Light and ripple timing use client CSS. Static resting frame for reduced motion.
- Pet is a low, calico silhouette with a teal ribbon. The keepsake is a brass seed envelope. Furniture has a defined foot anchor and interactive reach. Collectibles never resemble currencies or paid perks.
- Magnific is the art source. Preserve creation links, source-cell order and derivation in the asset manifest. Atlas normalization, masking, alpha cleanup, downsampling and WebP packing are build-time operations. Runtime only loads project-owned static textures.

## Magnific originals

Four designs were generated in the shared NUGAOM WORLD 2.0 project using the existing plaza map and traveler as visual references. Each creation cost 80 credits, totaling 320 credits. The production build serves the packed WebPs directly. [Magnific project](https://www.magnific.com/app/project/5b7c7669-f7bf-4750-90dc-e699d7a1a5dd)

| Working PNG | Source cells in reading order | Used for | Original |
| --- | --- | --- | --- |
| `traveler.png` | Idle, left step, right step, sit, sleep, wave | Short-haired actor base atlas and portraits | [Traveler poses](https://www.magnific.com/app/creation/yiquvvGPW9) |
| `nursery.png` | Gardener, greenhouse, champaca, bench | Clickable NPC, building, tree and furniture on the existing map | [Nursery and gardener](https://www.magnific.com/app/creation/jUmopXKLD0) |
| `kit.png` | Cape, seed envelope, calico at rest, calico walking | Clothing layer, collectible and pet poses | [Equipment and companion](https://www.magnific.com/app/creation/lJatXhMgv9) |
| `cover.png` | One continuous painted view of the fountain district | District header on desktop and mobile | [Fountain district](https://www.magnific.com/app/creation/s7vIIuEl8e) |

## Export into the existing engine

1. Download the four originals from Magnific and use the working filenames above. Use a local Python environment with Pillow.
2. Run `python3 scripts/pack-world2-art.py /path/to/originals` from the repository. The packer reads the existing base costumes from `public/community/costumes/` and writes to `public/community/world-2/`.
3. The base and cape sheets share a 1344 × 224 canvas with six 224 × 224 cells. The character's ground anchor is centered at pixel 217. The cape has a separate placement per pose. Hats and hand slots use anchors in the renderer. Portraits and share cards consume the composited WebPs under `looks/`.
4. Equip **ผ้าคลุมนักสำรวจคลอง** with the short-haired traveler to inspect all six original frames. The other five character bodies keep their familiar shapes with separate cape overlays for standing and sitting. Their sleeping pose uses a transform. The calico has two poses in the canal outfit. Owl and bull currently use the existing sprites.

The terrain, fountain footprint, building entrances, and scanner stalls use the existing day/night maps. The new panorama is a district illustration. To add another actor with six hand-aligned poses, retain the same cell order, frame pivot and cape anchors and compare the walk, seat, sleep and greeting at mobile zoom.
