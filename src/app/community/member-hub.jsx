'use client';

import { useState } from 'react';
import CommunityHub from '../../components/community-hub.jsx';
import Plaza from './plaza.jsx';
import styles from './plaza.module.css';

export default function MemberHub({ appearance, days }) {
  const [equipped, setEquipped] = useState(appearance);
  return <div className={styles.memberHub}><CommunityHub plaza={Plaza} plazaProps={{ appearance: equipped, days, onEquipped: setEquipped }} /></div>;
}
