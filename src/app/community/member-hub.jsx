'use client';

import CommunityHub from '../../components/community-hub.jsx';
import Plaza from './plaza.jsx';
import styles from './plaza.module.css';

export default function MemberHub() {
  return <div className={styles.memberHub}><CommunityHub plaza={Plaza} /></div>;
}
