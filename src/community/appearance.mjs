export const characters = [
  { id: 'short', name: 'ผมสั้น' },
  { id: 'braid', name: 'ผมเปีย' },
];
export const costumes = [
  { id: 'traveler', name: 'ชุดนักเดินทาง', detail: 'เสื้อคลุมสั้นและสายหนังไขว้' },
  { id: 'scholar', name: 'ชุดนักปราชญ์', detail: 'เสื้อคลุมยาวปักดิ้นและสายคาดเอว' },
  { id: 'knight', name: 'ชุดอัศวิน', detail: 'เกราะบ่าเงินและเสื้อคลุมสีชาด' },
];
export const poses = ['standing', 'seated'];
export const defaultAppearance = { character: 'short', costume: 'traveler', pose: 'standing', alias: '' };

export function validAppearance(value) {
  return characters.some(c => c.id === value?.character)
    && costumes.some(c => c.id === value.costume)
    && poses.includes(value.pose)
    && typeof value.alias === 'string' && value.alias.length <= 24
    && !/[\u0000-\u001f\u007f]/u.test(value.alias);
}

export function readAppearance(json) {
  try {
    const value = JSON.parse(json);
    if (validAppearance(value)) return value;
    if (value && (value.body === 0 || value.body === 1)) {
      return { ...defaultAppearance, character: characters[value.body].id,
        pose: [1,2].includes(value.pose) ? 'seated' : 'standing',
        alias: typeof value.alias === 'string' ? value.alias.trim().slice(0,24) : '' };
    }
  } catch {}
  return { ...defaultAppearance };
}

export function spritePath({ character, costume, pose }) {
  return `/community/costumes/${character}-${costume}-${pose}.webp`;
}
