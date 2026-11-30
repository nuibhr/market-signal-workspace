import { plazaGmName } from '../../community/appearance.mjs';
import styles from './plaza.module.css';

export function PlazaName({ name, isGm }) {
  return isGm
    ? <span className={styles.gmName}>{plazaGmName(name)}</span>
    : <span>{name}</span>;
}

export default function PlazaNameplate({ name, isGm, title, tone = '', children }) {
  return (
    <span className={`${styles.nameplate} ${isGm ? styles.gmPlate : tone}`}>
      {isGm ? <>
        <PlazaName name={name} isGm />
        {title && <small className={styles.gmTitle}>{title}</small>}
      </> : <>{children}<PlazaName name={name} /></>}
    </span>
  );
}
