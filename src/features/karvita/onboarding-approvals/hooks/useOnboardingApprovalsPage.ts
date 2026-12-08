'use client';

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOffsetLimitInfiniteList } from '@/hooks/useOffsetLimitInfiniteList';
import { useSyncedUrlParam } from '@/hooks/useSyncedUrlParam';
import { IS_MOCK_MODE } from '@/lib/api-mode';
import { DASHBOARD_QUERY } from '@/lib/dashboard-query-keys';
import { QUERY_STALE_MS } from '@/lib/query-stale';
import { scheduleUndoableMutation } from '@/lib/undoable-mutation';
import {
  resolveListSearchQuery,
  SEARCH_DEBOUNCE_MS,
} from '@/lib/search-debounce';
import {
  ONBOARDING_APPROVALS_PAGE_SIZE,
  OnboardingApprovalsService,
} from '@/services/onboarding-approvals.service';
import { useDashboardModuleCache } from '@/store/useDashboardModuleCache';
import { isStaffAdminRole } from '@/types/role-taxonomy';
import type {
  ApprovalFilterTab,
  OnboardingApprovalUser,
} from '@/types/onboarding-approvals';

import { ONBOARDING_APPROVAL_TABS } from '../constants';
import {
  ONBOARDING_APPROVALS_CACHE_NAMESPACE,
  ONBOARDING_APPROVALS_CHROME_ID,
  onboardingApprovalsListResetKey,
} from '../lib/onboardingApprovalsListKeys';

const ONBOARDING_TAB_KEYS = ONBOARDING_APPROVAL_TABS.map(
  (item) => item.key
) as ApprovalFilterTab[];

/** دستیار ادمین / ادمین کل در لیست نمایش داده می‌شوند ولی از مسیر /users قابل رد یا حذف نیستند. */
const STAFF_ADMIN_ACTION_BLOCKED_MESSAGE =
  'این عملیات برای حساب ادمین از این بخش پشتیبانی نمی‌شود.';

type OnboardingChrome = {
  tab: ApprovalFilterTab;
  query: string;
  province: string;
};

export function useOnboardingApprovalsPage() {
  const getChrome = useDashboardModuleCache((s) => s.getChrome);
  const setChrome = useDashboardModuleCache((s) => s.setChrome);
  const cachedChrome = getChrome<OnboardingChrome>(
    ONBOARDING_APPROVALS_CHROME_ID
  );

  const [tab, setTab] = useSyncedUrlParam<ApprovalFilterTab>({
    name: 'tab',
    allowed: ONBOARDING_TAB_KEYS,
    defaultValue: 'pending_admin',
    preferWhenMissing: cachedChrome?.tab,
  });
  const [query, setQuery] = useState(() => cachedChrome?.query ?? '');
  const [province, setProvince] = useState(
    () => cachedChrome?.province ?? 'all'
  );
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);

  const [actionBusy, setActionBusy] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const listQuery = resolveListSearchQuery(query, debouncedQuery);
  const resetKey = onboardingApprovalsListResetKey(tab, listQuery, province);

  useEffect(() => {
    setChrome<OnboardingChrome>(ONBOARDING_APPROVALS_CHROME_ID, {
      tab,
      query,
      province,
    });
  }, [tab, query, province, setChrome]);

  const provincesQuery = useQuery({
    queryKey: DASHBOARD_QUERY.onboardingApprovalsProvinces,
    queryFn: () => OnboardingApprovalsService.listProvinces(),
    staleTime: QUERY_STALE_MS.module,
    retry: false,
  });
  const provinces = provincesQuery.data ?? [];

  const fetchPage = useCallback(
    async ({ offset, limit }: { offset: number; limit: number }) => {
      const page = await OnboardingApprovalsService.listPage({
        status: tab,
        query: listQuery,
        province,
        offset,
        limit,
      });
      return {
        items: page.items,
        total: page.total,
        hasMore: page.hasMore,
      };
    },
    [tab, listQuery, province]
  );

  const list = useOffsetLimitInfiniteList<OnboardingApprovalUser>({
    resetKey,
    fetchPage,
    pageSize: ONBOARDING_APPROVALS_PAGE_SIZE,
    cacheNamespace: ONBOARDING_APPROVALS_CACHE_NAMESPACE,
  });

  const {
    items,
    total,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    loadMore,
    reload,
    patchItems,
    clearLoadMoreError,
  } = list;

  useEffect(() => {
    return OnboardingApprovalsService.subscribeDirectoryChanges(() => {
      void reload();
    });
  }, [reload]);

  const selectedUser =
    items.find((user) => user.id === selectedId) ?? null;

  const changeTab = useCallback(
    (next: ApprovalFilterTab) => {
      setTab(next);
      setQuery('');
      setProvince('all');
      setSelectedId(null);
      setShowRejectForm(false);
      setRejectReason('');
    },
    [setTab]
  );

  const selectUser = useCallback((user: OnboardingApprovalUser | null) => {
    setSelectedId(user?.id ?? null);
    setShowRejectForm(false);
    setRejectReason('');
  }, []);

  const approveUser = useCallback(
    async (user: OnboardingApprovalUser) => {
      setActionBusy(true);
      try {
        await OnboardingApprovalsService.approveIdentityDoc(user.id);
        setSelectedId(null);
        setShowRejectForm(false);
        setRejectReason('');
        await reload();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'تایید صلاحیت ناموفق بود.'
        );
      } finally {
        setActionBusy(false);
      }
    },
    [reload]
  );

  const submitReject = useCallback(
    async (user: OnboardingApprovalUser) => {
      if (!IS_MOCK_MODE && isStaffAdminRole(user.role)) {
        toast.error(STAFF_ADMIN_ACTION_BLOCKED_MESSAGE);
        return;
      }
      if (!rejectReason.trim()) {
        toast.warning(
          'لطفاً علت نقص یا عدم تایید مدارک را بنویسید یا انتخاب کنید.'
        );
        return;
      }
      setActionBusy(true);
      try {
        await OnboardingApprovalsService.rejectIdentityDoc(
          user.id,
          rejectReason
        );
        setSelectedId(null);
        setShowRejectForm(false);
        setRejectReason('');
        await reload();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'رد صلاحیت ناموفق بود.'
        );
      } finally {
        setActionBusy(false);
      }
    },
    [rejectReason, reload]
  );

  const deleteUser = useCallback(
    (user: OnboardingApprovalUser) => {
      if (!IS_MOCK_MODE && isStaffAdminRole(user.role)) {
        toast.error(STAFF_ADMIN_ACTION_BLOCKED_MESSAGE);
        return;
      }

      let snapshot: OnboardingApprovalUser[] = [];
      let snapshotTotal = 0;
      const wasSelected = selectedId === user.id;
      const label = user.fullName?.trim() || 'این کاربر';

      scheduleUndoableMutation({
        tone: 'error',
        message: `کاربر «${label}» حذف شد.`,
        undoLabel: 'لغو',
        // real: تا بسته شدن toast درخواست DELETE نمی‌رود تا «لغو» واقعی باشد.
        // mock: حذف فوری تا قبل از reload در حافظه بماند؛ «لغو» همان رکورد را برمی‌گرداند.
        deferCommit: !IS_MOCK_MODE,
        apply: () => {
          patchItems(
            (prev) => {
              snapshot = prev;
              return prev.filter((item) => item.id !== user.id);
            },
            (prevTotal) => {
              snapshotTotal = prevTotal;
              return Math.max(0, prevTotal - 1);
            }
          );
          if (wasSelected) {
            setSelectedId(null);
            setShowRejectForm(false);
            setRejectReason('');
          }
        },
        revert: () => {
          patchItems(() => snapshot, () => snapshotTotal);
          if (wasSelected) setSelectedId(user.id);
        },
        commit: () => OnboardingApprovalsService.deleteUser(user.id),
        reverse: () => OnboardingApprovalsService.restoreUser(user.id),
        onCommitted: async () => {
          await reload();
        },
        onError: (error) => {
          toast.error(
            error instanceof Error ? error.message : 'حذف کاربر ناموفق بود.'
          );
        },
      });
    },
    [patchItems, reload, selectedId]
  );

  const handleLoadMore = useCallback(() => {
    void loadMore();
  }, [loadMore]);

  const handleRetryLoadMore = useCallback(() => {
    clearLoadMoreError();
    void loadMore();
  }, [clearLoadMoreError, loadMore]);

  const handleReload = useCallback(() => {
    void reload();
  }, [reload]);

  return {
    tab,
    changeTab,
    query,
    setQuery,
    province,
    setProvince,
    provinces,
    users: items,
    total,
    hasMore,
    isLoading,
    isLoadingMore,
    error,
    loadMoreError,
    loadMore: handleLoadMore,
    retryLoadMore: handleRetryLoadMore,
    reload: handleReload,
    clearLoadMoreError,
    actionBusy,
    selectedUser,
    selectUser,
    showRejectForm,
    setShowRejectForm,
    rejectReason,
    setRejectReason,
    approveUser,
    submitReject,
    deleteUser,
  };
}

export type UseOnboardingApprovalsPageReturn = ReturnType<
  typeof useOnboardingApprovalsPage
>;
