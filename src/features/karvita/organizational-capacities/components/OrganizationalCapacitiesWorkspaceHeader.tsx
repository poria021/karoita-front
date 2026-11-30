'use client';

import {
  KvSelect,
  KvSelectContent,
  KvSelectItem,
  KvSelectTrigger,
  KvSelectValue,
} from '@/components/shared/fields/KvSelect';
import { formatTermOptionLabel } from '@/features/karvita/syllabus-config/constants';
import { sortTermsNewestFirst } from '@/utils/sortTermsNewestFirst';
import { KvFeatureIntro } from '@/components/shared/shell/KvFeatureIntro';

import { CAPACITY_FEATURE } from '../constants';

type OrganizationalCapacitiesWorkspaceHeaderProps = {
  termId: string;
  terms: Array<{ id: string; title: string }>;
  termsPending?: boolean;
  onTermChange: (termId: string) => void;
};

export function OrganizationalCapacitiesWorkspaceHeader({
  termId,
  terms,
  termsPending = false,
  onTermChange,
}: OrganizationalCapacitiesWorkspaceHeaderProps) {
  const selectedTermId = terms.some((term) => term.id === termId)
    ? termId
    : terms[0]?.id;

  return (
    <div
      data-slot="organizational-capacities-workspace-header"
      className="border-b border-kv-border-muted pb-kv-group"
    >
      <KvFeatureIntro
        title={CAPACITY_FEATURE.title}
        description={CAPACITY_FEATURE.description}
        className="gap-kv-inline lg:items-center"
        actions={
          <div className="w-full shrink-0 lg:w-52">
            {selectedTermId ? (
              <KvSelect value={selectedTermId} onValueChange={onTermChange}>
                <KvSelectTrigger
                  aria-label="نیم‌سال تحصیلی"
                  className="bg-kv-surface shadow-kv-soft"
                >
                  <KvSelectValue placeholder="نیم‌سال تحصیلی" />
                </KvSelectTrigger>
                <KvSelectContent>
                  {sortTermsNewestFirst(terms, (term) => term.title).map((term) => (
                    <KvSelectItem key={term.id} value={term.id}>
                      {formatTermOptionLabel(term.title)}
                    </KvSelectItem>
                  ))}
                </KvSelectContent>
              </KvSelect>
            ) : (
              <div className="flex h-11 items-center rounded-kv-control border border-kv-border-muted bg-kv-surface-subtle px-kv-group text-xs font-medium text-kv-text-faint">
                {termsPending
                  ? 'در حال بارگذاری نیم‌سال...'
                  : 'نیم‌سالی یافت نشد'}
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
