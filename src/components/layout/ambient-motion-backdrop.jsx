'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export default function AmbientMotionBackdrop() {
  const pathname = usePathname();
  const [allowVideo, setAllowVideo] = useState(false);

  useEffect(() => {
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const saveData = typeof navigator !== 'undefined' && navigator.connection?.saveData;
    if (!prefersReduced && !saveData) {
      setAllowVideo(true);
    }
  }, []);

  // Community plaza renders its own dedicated day/night Magnific Move world loop
  if (pathname?.startsWith('/community')) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        opacity: pathname === '/' ? 0.34 : 0.22,
      }}
    >
      {allowVideo ? (
        <video
          src="/media/motion/global-ambient-bg.mp4"
          poster="/media/motion/global-ambient-poster.webp"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'saturate(1.08) contrast(1.04)',
          }}
        />
      ) : (
        <img
          src="/media/motion/global-ambient-poster.webp"
          alt=""
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 25%, rgba(7, 12, 20, 0.25), rgba(7, 12, 20, 0.86) 82%)',
        }}
      />
    </div>
  );
}
