'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Calendar,
  Compass,
  Globe2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { buildReturnHref, marketLabelForOrigin, resolveReturnOrigin } from './return-context.mjs';

export const PRO_TOOLS_CONFIG = [
  {
    id: 'risk',
    href: '/risk',
    label: 'คำนวณไม้ & 2R',
    sublabel: 'คุมพอร์ตด้วยความเสี่ยง 2R ไม่ให้พอร์ตแตก',
    icon: BarChart3,
    badge: '2R Risk',
    color: '#0d9488',
  },
  {
    id: 'backtest',
    href: '/backtest',
    label: 'Backtest & ผลงาน',
    sublabel: 'ทดสอบย้อนหลังแท่งปิด EOD จริงเต็มตลาด',
    icon: TrendingUp,
    badge: '2R Audit',
    color: '#0284c7',
  },
  {
    id: 'research',
    href: '/research',
    label: 'Research Studio',
    sublabel: 'วิเคราะห์หุ้นโลก กราฟ งบ Valuation และ Research Paper',
    icon: BookOpen,
    badge: 'STUDIO',
    color: '#2563eb',
  },
  {
    id: 'thai',
    href: '/thai',
    label: 'หุ้นไทย Stage 2',
    sublabel: 'โพยเช้า 09:30 & การบ้านเย็น 17:30',
    icon: Compass,
    badge: 'SET100',
    color: '#059669',
  },
  {
    id: 'dr',
    href: '/dr',
    label: 'DR80 หุ้นโลก',
    sublabel: 'Fair Value Shield & โพย DR80',
    icon: Globe2,
    badge: 'DR80',
    color: '#818cf8',
  },
  {
    id: 'calendar',
    href: '/calendar',
    label: 'ปฏิทินเศรษฐกิจ',
    sublabel: 'เช็กวันประกาศตัวเลขสำคัญก่อนเข้าเทรด',
    icon: Calendar,
    badge: 'Macro',
    color: '#d97706',
  },
];

export default function ProToolsNav({ current = 'risk' }) {
  const [returnHref, setReturnHref] = useState('/thai');

  useEffect(() => {
    setReturnHref(resolveReturnOrigin({ fallback: '/thai' }));
  }, [current]);

  const returnLabel = marketLabelForOrigin(returnHref);

  return (
    <div className="ng-pro-suite-nav">
      <div className="ng-pro-suite-inner">
        <div className="ng-pro-suite-left">
          <Link
            href={returnHref}
            className="ng-suite-back-pill"
            title={`กลับสู่${returnLabel}`}
          >
            <ArrowLeft size={14} />
            <span>กลับ{returnLabel}</span>
          </Link>
          <div className="ng-suite-title-group">
            <span className="ng-suite-badge">
              <Sparkles size={12} /> PRO TRADING TOOLS
            </span>
            <span className="ng-suite-divider">/</span>
            <span className="ng-suite-caption">เครื่องมือช่วยเทรดมือโปร</span>
          </div>
        </div>

        {/* Navigation Pills */}
        <nav className="ng-pro-suite-pills" aria-label="สลับเครื่องมือช่วยเทรดมือโปร">
          {PRO_TOOLS_CONFIG.map((tool) => {
            const Icon = tool.icon;
            const isActive = current === tool.id;
            const toolHref = ['thai', 'dr', 'us', 'tfex'].includes(tool.id)
              ? tool.href
              : buildReturnHref(tool.href, returnHref);
            return (
              <Link
                key={tool.id}
                href={toolHref}
                className={`ng-pro-pill ${isActive ? 'is-active' : ''}`}
                style={{ '--pill-accent': tool.color }}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="ng-pill-icon">
                  <Icon size={14} />
                </span>
                <span className="ng-pill-text">{tool.label}</span>
                <span className="ng-pill-badge">{tool.badge}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
