import { gearById, gearPlacement, gearSlots } from '../../community/gear.mjs';
import { spritePath } from '../../community/appearance.mjs';
import styles from './city.module.css';
import plaza from './plaza.module.css';

const root = '/community/world-2/';
const frames = { standing: 'idle', seated: 'sit', sleeping: 'sleep' };
const framesX = { idle: 0, sit: 60, sleep: 80, wave: 100, walk: 20 };

export function CitySprite({ appearance, facing, walking, emote, alt, className, style }) {
  const prototype = appearance.character === 'short';
  const lying = appearance.pose === 'sleeping';
  const motion = walking ? 'walk' : (emote === 'wave' && appearance.pose === 'standing') ? 'wave' : frames[appearance.pose] || 'idle';
  const pose = appearance.pose === 'seated' ? 'seated' : 'standing';
  const gear = gearSlots.map(slot => gearById.get(appearance[slot])).filter(Boolean);
  return <span data-city-sprite={motion} data-facing={facing} className={styles.facing}>
    <span data-atlas={prototype} data-lying={!prototype && lying} className={styles.figure}>
      {prototype ? <span role="img" aria-label={alt} className={[className,styles.atlas].filter(Boolean).join(' ')}
        style={{ ...style, '--frame-x': framesX[motion] + '%' }}>
        <span className={styles.bodyFrame} /><span className={styles.clothFrame} />
      </span> : <>
        <img src={spritePath({ ...appearance, costume: 'traveler', pose })} alt={alt} className={className} style={style} />
        <img src={root + 'looks/' + appearance.character + '-' + pose + '-cloth.webp'} alt="" className={styles.fullCloth} />
      </>}
      {gear.map(item => {
        const p = gearPlacement(item.slot, appearance);
        const atlasY = item.slot === 'hat' ? (motion === 'sit' ? 0.22 : 0.11) : (motion === 'sit' ? 0.68 : 0.59);
        const x = prototype && motion === 'sleep' ? (item.slot === 'hat' ? .16 : .44) : p.x;
        const y = prototype ? (motion === 'sleep' ? .77 : atlasY) : p.y;
        return <img key={item.slot} alt="" src={item.image} data-tier={item.tier.id} className={plaza.wornGear}
          style={{ left: x*100+'%', top: y*100+'%', height: (prototype ? p.size*.76 : p.size)*100+'%' }} />;
      })}
    </span>
  </span>;
}

export function CityPet({ appearance, fallback, walking = false, facing, className }) {
  if (!fallback) return null;
  if (appearance?.costume !== 'canal' || appearance.pet !== 'cat') return <img src={fallback} alt="" className={className} />;
  return <img src={root + (walking ? 'cat-walk' : 'cat-idle') + '.webp'} alt="แมวประจำลาน"
    data-city-pet={walking ? 'walk' : 'idle'} data-facing={facing} className={[className,styles.cat].join(' ')} />;
}
