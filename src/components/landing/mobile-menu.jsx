'use client';

import { useRef } from 'react';
import { Menu } from 'lucide-react';

export default function MobileMenu({ children }) {
  const menu = useRef(null);
  function close() {
    menu.current.open = false;
    menu.current.querySelector('summary').focus({ preventScroll: true });
  }
  return <details ref={menu} className="ng-mobile-menu"
    onKeyDown={event => { if (event.key === 'Escape') close(); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) menu.current.open = false; }}>
    <summary><Menu size={17} aria-hidden="true" /> เมนู</summary>
    <div onClick={event => { if (event.target.closest('a')) close(); }}>{children}</div>
  </details>;
}
