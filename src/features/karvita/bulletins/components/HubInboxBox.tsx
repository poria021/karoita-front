'use client';

import type { ReactNode } from 'react';

import { KvTypography } from '@/components/shared/KvTypography';
import { toPersianDigits } from '@/utils/persianDigits';

type HubInboxBoxProps = {
  titleId: string;
  title: string;
  count?: number;
  icon: ReactNode;
  /** اکشن سمت چپ هدر (مثلاً «خواندن همه»). */
  headerAction?: ReactNode;
  children: ReactNode;
};

/**
 * باکس دریافتی/اعلان هاب — ارتفاع ثابت تا با لود داده جابه‌جا نشود.
 * در موبایل و دسکتاپ همیشه باز است (کشویی نیست).
 */
export function HubInboxBox({
  titleId,
  title,
  count,
  icon,
  headerAction,
  children,
}: HubInboxBoxProps) {
  return (
    <section
      aria-labelledby={titleId}
      className="flex h-[min(28rem,70dvh)] flex-col gap-kv-group overflow-hidden rounded-kv-shell border border-kv-border/70 bg-kv-surface p-kv-group shadow-kv-soft"
    >
      <header className="flex shrink-0 items-center gap-kv-inline border-b border-kv-border-muted pb-kv-group">
        <div className="flex min-w-0 flex-1 items-center gap-kv-inline text-start">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-kv-control bg-kv-brand-soft text-kv-brand-soft-fg">
            {icon}
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-kv-pair">
            <KvTypography variant="subtitle" as="h3" id={titleId}>
              {title}
            </KvTypography>
            {count != null && count > 0 ? (
              <KvTypography
                variant="caption"
                tone="muted"
                as="span"
                className="font-medium"
              >
                ({toPersianDigits(String(count))})
              </KvTypography>
            ) : null}
          </div>
        </div>
        {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}
