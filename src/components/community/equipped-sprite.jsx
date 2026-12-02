'use client';

import { gearById, gearPlacement, gearSlots } from '../../community/gear.mjs';
import { useEffect, useRef, useState } from 'react';
import { CityPet, CitySprite } from './city-sprite.jsx';
import city from './city.module.css';
import styles from './plaza.module.css';

export default function EquippedSprite({ appearance, facing, walking = false, emote, ...imageProps }) {
  const items = gearSlots.map(slot => gearById.get(appearance?.[slot])).filter(Boolean);
  if (appearance?.costume === 'canal') {
    return <CitySprite appearance={appearance} facing={facing} walking={walking} emote={emote} {...imageProps} />;
  }
  const sleeping = appearance?.pose === 'sleeping';
  if (!items.length && !sleeping) {
    return <img {...imageProps} className={[imageProps.className, facing === 'left' && styles.flipLeft].filter(Boolean).join(' ')} />;
  }
  return (
    <span className={styles.equippedBody} style={{ transform: facing === 'left' ? 'scaleX(-1)' : undefined }}>
      <span className={city.legacyBody} data-lying={sleeping}>
      <img {...imageProps} />
      {items.map(item => {
        const { x, y, size } = gearPlacement(item.slot, appearance);
        return <img key={item.slot} className={`${styles.wornGear} ${styles.gearGlow}`} data-tier={item.tier.id} src={item.image} alt=""
          style={{ '--rarity': item.tier.color, left: x * 100 + '%', top: y * 100 + '%', height: size * 100 + '%' }} />;
      })}
      </span>
    </span>
  );
}


// The presence poll can arrive after the source walk already ended. Animate
// a received coordinate change during the same interpolation as the map pin.
export function PeerSprite({ appearance, src, alt, pet, x, y, facing, emote }) {
  const previous = useRef([x,y]);
  const [walking,setWalking] = useState(false);
  useEffect(() => {
    if (previous.current[0] === x && previous.current[1] === y) return;
    previous.current = [x,y];
    setWalking(true);
    const timer = setTimeout(() => setWalking(false), 850);
    return () => clearTimeout(timer);
  }, [x,y]);
  return <>
    <EquippedSprite appearance={appearance} src={src} alt={alt} facing={facing}
      walking={walking} emote={emote} className={styles.spriteImg} />
    <CityPet appearance={appearance} fallback={pet} facing={facing} walking={walking} className={styles.petImg} />
  </>;
}
