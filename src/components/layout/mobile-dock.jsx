'use client';

import Link from 'next/link';
import { scanDeskHref } from '../../markets/market-pages.mjs';
import { usePathname } from 'next/navigation';
import { CandlestickChart, Globe2, Home, Users, User } from 'lucide-react';

const DOCK_ITEMS = [
  { label: 'หน้าหลัก', href: '/', icon: Home },
  { label: 'ลานคอมมู', href: '/community', icon: Users },
  { label: 'หุ้นไทย', href: '/thai', icon: CandlestickChart },
  { label: 'DR', href: '/dr', icon: Globe2 },
  { label: 'บัญชี', href: '/account', icon: User },
];

export default function MobileDock() {
  const pathname = usePathname();

  return (
    <nav className="ng-mobile-dock" aria-label="แถบนำทางด่วนบนมือถือ">
      <div className="ng-mobile-dock-inner">
        {DOCK_ITEMS.map((item) => {
          const IconComponent = item.icon;
          const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={pathname === '/' ? scanDeskHref(item.href.slice(1)) ?? item.href : item.href}
              className={`ng-dock-item ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <div className="ng-dock-icon-wrap">
                <IconComponent size={24} />
              </div>
              <span className="ng-dock-label">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
