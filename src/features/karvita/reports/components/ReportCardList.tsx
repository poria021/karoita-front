'use client';

import { useId, useMemo, useState } from 'react';

import { FaIcon } from '@/components/shared/FaIcon';
import { KvButton } from '@/components/shared/KvButton';
import {
  KvSelect,
  KvSelectContent,
  KvSelectItem,
  KvSelectTrigger,
  KvSelectValue,
} from '@/components/shared/fields/KvSelect';
import { KvMobileListShell } from '@/components/shared/table/KvMobileListShell';
import {
  cellContent,
  StatusBadge,
} from '@/features/karvita/reports/components/ReportCells';
import type { AdminReportPageModel } from '@/features/karvita/reports/hooks/useAdminReportPage';
import type { ReportColumnDef, ReportRow } from '@/types/reports';
import { cn } from '@/lib/utils';
import { faIcons } from '@/utils/iconMap';
import { toPersianDigits } from '@/utils/persianDigits';

const COMPARE_SELECT_OFF = '0';
const COMPARE_SELECT_ON = '1';

type ReportCardListProps = {
  page: AdminReportPageModel;
};

type CardLayout = {
  titleCol: ReportColumnDef | undefined;
  /** هویت فراگیر (استان، دانشکده) که زیر نام روی کارتِ بسته دیده می‌شود. */
  identityCols: ReportColumnDef[];
  statusCol: ReportColumnDef | undefined;
  /** فیلدهای مهم که همیشه روی کارت دیده می‌شوند. */
  primaryCols: ReportColumnDef[];
  /** بقیهٔ فیلدها که پشت «جزئیات بیشتر» جمع می‌شوند. */
  secondaryCols: ReportColumnDef[];
  metricCols: ReportColumnDef[];
  hasScoresAction: boolean;
};

/** ستون‌های هویتیِ گزارش فراگیران، به ترتیب نمایش زیر نام. */
const IDENTITY_COLUMN_IDS = ['province', 'faculty'] as const;

/** شمارهٔ موبایلِ زیر نام (secondaryKey) روی کارت نمی‌آید؛ داخل جزئیات می‌رود. */
const PHONE_DETAIL_COL: ReportColumnDef = {
  id: 'phone-detail',
  title: 'شماره موبایل',
  kind: 'phone',
};

/** تعداد فیلدهای اطلاعاتی که بدون باز کردن کارت دیده می‌شوند. */
const PRIMARY_FIELD_COUNT = 2;

/**
 * ستون اول همیشه «نام» است و عنوان کارت می‌شود. بقیه بر اساس نوع به این
 * گروه‌ها تقسیم می‌شوند: وضعیت (کنار عنوان)، شاخص‌های درصدی (همیشه دیده
 * می‌شوند)، فیلدهای اطلاعاتی (دو تای اول همیشه دیده می‌شوند، بقیه تاشو) و
 * دکمهٔ ریز نمرات.
 */
function splitColumns(columns: ReportColumnDef[]): CardLayout {
  const [titleCol, ...rest] = columns;
  const identityCols = IDENTITY_COLUMN_IDS.map((id) =>
    rest.find((c) => c.id === id)
  ).filter((c): c is ReportColumnDef => Boolean(c));
  const fieldCols = rest.filter(
    (c) =>
      c.kind !== 'status' &&
      c.kind !== 'percent' &&
      c.kind !== 'scores-action' &&
      !identityCols.includes(c)
  );
  return {
    titleCol,
    identityCols,
    statusCol: rest.find((c) => c.kind === 'status'),
    metricCols: rest.filter((c) => c.kind === 'percent'),
    primaryCols: fieldCols.slice(0, PRIMARY_FIELD_COUNT),
    secondaryCols: fieldCols.slice(PRIMARY_FIELD_COUNT),
    hasScoresAction: rest.some((c) => c.kind === 'scores-action'),
  };
}

/** فیلدهای بلند (دروس، مدرسه، متن طولانی) کل عرض کارت را می‌گیرند. */
function isWideField(col: ReportColumnDef, row: ReportRow): boolean {
  if (col.kind === 'courses' || col.kind === 'two-line') return true;
  if (col.kind !== 'text') return false;
  const v = row[col.sortKey ?? col.id];
  return typeof v === 'string' && v.length > 22;
}

function MetricRow({
  title,
  value,
  showZero,
}: {
  title: string;
  value: number | null;
  showZero?: boolean;
}) {
  // صفر = ثبت‌نشده (مگر ستون `showZero` داشته باشد).
  const empty = value === null || (value === 0 && !showZero);
  const pct = empty ? 0 : Math.min(100, Math.max(0, value));
  return (
    <div className="flex flex-col gap-kv-field">
      <div className="flex items-baseline justify-between gap-kv-pair">
        <span className="min-w-0 text-[0.6875rem] font-bold text-kv-text-faint">
          {title}
        </span>
        <span className="shrink-0 text-xs font-black tabular-nums text-kv-text">
          {empty ? '—' : `${toPersianDigits(value)}٪`}
        </span>
      </div>
      {empty ? null : (
        <div
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-1.5 overflow-hidden rounded-full bg-kv-surface-muted"
        >
          <div
            className="h-full rounded-full bg-kv-brand transition-[width] duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

type FieldGridProps = {
  page: AdminReportPageModel;
  row: ReportRow;
  cols: ReportColumnDef[];
  id?: string;
  /** بدون خط و فاصلهٔ بالا (داخل بخش بازشونده). */
  bare?: boolean;
};

/** شبکهٔ برچسب/مقدار (dt/dd) مشترک بین بخش اصلی و بخش تاشو. */
function FieldGrid({ page, row, cols, id, bare }: FieldGridProps) {
  return (
    <dl
      id={id}
      className={cn(
        'grid grid-cols-2 gap-x-kv-group gap-y-kv-inline',
        !bare && 'border-t border-kv-border-muted pt-kv-inline'
      )}
    >
      {cols.map((col) => (
        <div
          key={col.id}
          className={
            isWideField(col, row)
              ? 'col-span-2 flex min-w-0 flex-col gap-kv-micro'
              : 'flex min-w-0 flex-col gap-kv-micro'
          }
        >
          <dt className="text-[0.6875rem] font-medium text-kv-text-faint">
            {col.title}
          </dt>
          <dd className="min-w-0 text-[0.8125rem] leading-5 font-bold break-words text-kv-text">
            {cellContent(col, row, page)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type ReportCardProps = {
  page: AdminReportPageModel;
  layout: CardLayout;
  row: ReportRow;
  index: number;
};

/** مقدار متنیِ ساده‌ی یک ستون؛ مقدار غیرمتنی نادیده گرفته می‌شود. */
function plainValue(col: ReportColumnDef, row: ReportRow): string | null {
  const v = row[col.sortKey ?? col.id];
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number') return toPersianDigits(v);
  return null;
}

function ReportCard({ page, layout, row, index }: ReportCardProps) {
  const {
    titleCol,
    identityCols,
    statusCol,
    primaryCols,
    secondaryCols,
    metricCols,
  } = layout;
  const hasScoresAction = layout.hasScoresAction;
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  if (!titleCol) return null;

  const selected = page.compareSelected.includes(row.id);
  const full = page.compareSelected.length >= page.compareMax && !selected;
  const phoneInTitle = titleCol.secondaryKey === 'phone' && Boolean(row.phone);
  const detailCols = [
    ...(phoneInTitle ? [PHONE_DETAIL_COL] : []),
    ...primaryCols,
    ...secondaryCols,
  ];
  const hasDetails =
    detailCols.length > 0 || metricCols.length > 0 || hasScoresAction;

  const identity = identityCols
    .map((col) => plainValue(col, row))
    .filter((v): v is string => Boolean(v))
    .join(' • ');

  return (
    <article
      data-selected={selected || undefined}
      className="flex h-full flex-col rounded-none border-y border-kv-border bg-kv-surface p-kv-compact transition-colors duration-150 data-[selected]:border-kv-brand-border data-[selected]:bg-kv-brand-soft sm:p-kv-group"
    >
      <header
        className={
          hasDetails
            ? 'flex cursor-pointer items-center gap-kv-inline'
            : 'flex items-center gap-kv-inline'
        }
        onClick={(event) => {
          if (!hasDetails) return;
          // کلیک روی لینک/دکمه/سلکت داخل عنوان نباید کارت را باز/بسته کند.
          if (
            (event.target as HTMLElement).closest(
              'a,button,label,[data-slot="kv-select-trigger"],[role="combobox"]'
            )
          ) {
            return;
          }
          setExpanded((v) => !v);
        }}
      >
        {page.canCompare && page.compareSelecting ? (
          <div
            className="w-[8.5rem] shrink-0"
            onClick={(event) => event.stopPropagation()}
          >
            <KvSelect
              value={selected ? COMPARE_SELECT_ON : COMPARE_SELECT_OFF}
              onValueChange={(next) => {
                if (!next) return;
                if (next === COMPARE_SELECT_ON && !selected) {
                  if (full) return;
                  page.toggleCompareSelect(row.id);
                } else if (next === COMPARE_SELECT_OFF && selected) {
                  page.toggleCompareSelect(row.id);
                }
              }}
            >
              <KvSelectTrigger
                aria-label={`انتخاب ${row.name ?? row.id} برای مقایسه`}
                className="h-9 data-[size=default]:h-9 data-[size=sm]:h-9"
                disabled={full && !selected}
              >
                <KvSelectValue />
              </KvSelectTrigger>
              <KvSelectContent>
                <KvSelectItem value={COMPARE_SELECT_OFF}>
                  انتخاب نشده
                </KvSelectItem>
                <KvSelectItem
                  value={COMPARE_SELECT_ON}
                  disabled={full && !selected}
                >
                  انتخاب‌شده
                </KvSelectItem>
              </KvSelectContent>
            </KvSelect>
          </div>
        ) : (
          <span
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-kv-surface-subtle text-[0.6875rem] font-bold tabular-nums text-kv-text-faint"
            aria-hidden
          >
            {toPersianDigits(index + 1)}
          </span>
        )}

        <div className="min-w-0 flex-1 text-start">
          <div className="text-[0.9375rem] leading-6 font-extrabold text-kv-text">
            {cellContent(
              phoneInTitle
                ? { ...titleCol, secondaryKey: undefined }
                : titleCol,
              row,
              page
            )}
          </div>
          {identity ? (
            <p className="truncate text-xs leading-5 text-kv-text-faint">
              {identity}
            </p>
          ) : null}
          {metricCols.length > 0 ? (
            <p className="mt-kv-micro flex flex-wrap items-center gap-x-kv-inline gap-y-kv-micro text-xs text-kv-text-faint">
              {metricCols.map((col) => {
                const v = row[col.sortKey ?? col.id];
                return (
                  <span
                    key={col.id}
                    className="inline-flex items-baseline gap-kv-micro"
                  >
                    <span>{col.title}</span>
                    <span className="font-black tabular-nums text-kv-text">
                      {typeof v === 'number' && (v !== 0 || col.showZero)
                        ? `${toPersianDigits(v)}٪`
                        : '—'}
                    </span>
                  </span>
                );
              })}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-kv-pair">
          {statusCol ? (
            <StatusBadge status={String(row.status ?? 'none')} />
          ) : null}
          {hasDetails ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={expanded ? detailsId : undefined}
              aria-label={expanded ? 'بستن جزئیات' : 'باز کردن جزئیات'}
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex size-8 items-center justify-center rounded-kv-control text-kv-text-faint transition-colors hover:bg-kv-surface-muted hover:text-kv-text focus-visible:ring-2 focus-visible:ring-kv-brand/40 outline-none"
            >
              <FaIcon
                icon={faIcons.chevronDown}
                size="2xs"
                className={cn(
                  'transition-transform',
                  expanded && 'rotate-180 text-kv-brand'
                )}
              />
            </button>
          ) : null}
        </div>
      </header>

      {expanded ? (
        <div
          id={detailsId}
          className="mt-kv-inline flex flex-col gap-kv-inline border-t border-kv-border-muted pt-kv-inline"
        >
          {detailCols.length > 0 ? (
            <FieldGrid page={page} row={row} cols={detailCols} bare />
          ) : null}

          {metricCols.length > 0 ? (
            <div className="grid gap-kv-inline">
              {metricCols.map((col) => {
                const v = row[col.sortKey ?? col.id];
                return (
                  <MetricRow
                    key={col.id}
                    title={col.title}
                    value={typeof v === 'number' ? v : null}
                    showZero={col.showZero}
                  />
                );
              })}
            </div>
          ) : null}

          {hasScoresAction ? (
            <KvButton
              type="button"
              size="sm"
              appearance="secondary"
              color="neutral"
              fullWidth
              className="max-sm:min-h-11"
              icon={<FaIcon icon={faIcons.eye} size="sm" />}
              onClick={() => page.openScores(row.id)}
            >
              مشاهده نمرات
            </KvButton>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * نمای کارتی گزارش فقط برای موبایل (زیر `md`).
 * تبلت و دسکتاپ همان `ReportTable` می‌مانند؛ داده و رندر سلول‌ها مشترک است.
 * هر کارت: عنوان + خط توضیح + وضعیت؛ با لمس کارت، همهٔ فیلدها، شاخص‌ها و
 * «مشاهده نمرات» باز می‌شوند (مثل کارت فراگیران) تا لیست کوتاه بماند.
 */
export function ReportCardList({ page }: ReportCardListProps) {
  const layout = useMemo(() => splitColumns(page.columns), [page.columns]);
  const hasRows = page.rows.length > 0;

  return (
    <KvMobileListShell
      isLoading={page.isLoading}
      isEmpty={!hasRows}
      hasItems={hasRows}
      emptyTitle="نتیجه‌ای پیدا نشد"
      emptyDescription="با این جستجو و فیلترها ردیفی وجود ندارد. فیلترها را کم کنید یا عبارت دیگری جستجو کنید."
      emptyActions={
        <KvButton
          type="button"
          appearance="secondary"
          onClick={page.clearFilters}
        >
          پاک کردن فیلترها
        </KvButton>
      }
    >
      {hasRows ? (
        <p className="px-kv-micro text-xs font-bold text-kv-text-faint">
          {toPersianDigits(page.total)} مورد
        </p>
      ) : null}
      <ul
        role="list"
        className="grid gap-kv-inline sm:grid-cols-2"
        aria-busy={page.isLoading || undefined}
      >
        {page.rows.map((row, index) => (
          <li
            key={row.id}
            className="min-w-0 [contain-intrinsic-size:auto_14rem] [content-visibility:auto]"
          >
            <ReportCard page={page} layout={layout} row={row} index={index} />
          </li>
        ))}
      </ul>
    </KvMobileListShell>
  );
}
