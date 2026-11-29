import { gearById, gearPlacement, gearSlots } from '../../community/gear.mjs';
import styles from './plaza.module.css';

export default function EquippedSprite({ appearance, facing, ...imageProps }) {
  const items = gearSlots.map(slot => gearById.get(appearance?.[slot])).filter(Boolean);
  if (!items.length) {
    return <img {...imageProps} className={[imageProps.className, facing === 'left' && styles.flipLeft].filter(Boolean).join(' ')} />;
  }
  return (
    <span className={styles.equippedBody} style={{ transform: facing === 'left' ? 'scaleX(-1)' : undefined }}>
      <img {...imageProps} />
      {items.map(item => {
        const { x, y, size } = gearPlacement(item.slot, appearance);
        return <img key={item.slot} className={`${styles.wornGear} ${styles.gearGlow}`} data-tier={item.tier.id} src={item.image} alt=""
          style={{ '--rarity': item.tier.color, left: x * 100 + '%', top: y * 100 + '%', height: size * 100 + '%' }} />;
      })}
    </span>
  );
}
