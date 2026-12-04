'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { marketLabelForOrigin, rememberMarketOrigin, resolveReturnOrigin } from './return-context.mjs';

export default function SmartBackLink({
  fallback = '/thai',
  currentPathname = '',
  className = '',
  style = undefined,
  prefix = 'กลับ',
}) {
  const [returnHref, setReturnHref] = useState(fallback);

  useEffect(() => {
    setReturnHref(resolveReturnOrigin({ fallback, currentPathname }));
  }, [fallback, currentPathname]);

  return (
    <Link
      href={returnHref}
      className={className}
      style={style}
      title={`กลับไปยัง${marketLabelForOrigin(returnHref)}`}
    >
      <ArrowLeft size={15} />
      <span>{prefix}{marketLabelForOrigin(returnHref)}</span>
    </Link>
  );
}

export function RememberMarketRoute({ marketId }) {
  useEffect(() => {
    if (marketId) rememberMarketOrigin(marketId);
  }, [marketId]);
  return null;
}
