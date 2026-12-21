import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import useAuthApi from '../useAuthApi';
import { fetchAccounts } from '@/services/transactions/accounts/queries';
import {
  cacheAccountsResponse,
  extractAccountsFromResponse,
  loadCachedAccountsResponse,
} from '@/services/transactions/accounts/local-cache';
import { adjustAccountBalance, CreateAccountType, UpdateAccountType, AdjustAccountBalanceType } from '@/services/transactions/accounts/mutation';
import { createAccountLocalFirst } from '@/services/transactions/accounts/create-local-first';
import { updateAccountLocalFirst } from '@/services/transactions/accounts/update-local-first';
import { deleteAccountLocalFirst } from '@/services/transactions/accounts/delete-local-first';
import { AccountBalanceTotals, AccountCategory, accountCategoryLabels } from '@/types/accountTypes';
import { toast } from 'sonner';
import {
  ACCOUNT_ADJUSTMENT_HISTORY_KEY,
  ACCOUNT_DETAIL_TRANSACTIONS_KEY,
} from "@/hooks/async/useAccountDetailTransactions";
import { ACCOUNT_DETAIL_ACTIVITIES_KEY } from "@/hooks/async/useAccountDetailActivities";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useSkipCachedNetworkFetch } from "@/hooks/useOfflineReadMode";

const readTotalsCurrency = (response: unknown): string | undefined => {
  if (!response || typeof response !== "object") {
    return undefined;
  }

  const root = response as Record<string, unknown>;
  const data =
    root.data && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;
  const totals = (data.balanceTotals ?? data.balance_totals) as
    | { currency?: unknown }
    | undefined;

  return typeof totals?.currency === "string" && totals.currency.trim()
    ? totals.currency
    : undefined;
};

export const useAccounts = () => {
  const { api, isAuthenticated } = useAuthApi({
    scope: "openid profile email read:current_user read:transactions",
  });
  const queryClient = useQueryClient();
  const [spaceCode] = useLocalStorage("spaceCode", "");

  const invalidateAccountQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ['accounts'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    await queryClient.invalidateQueries({ queryKey: [ACCOUNT_DETAIL_TRANSACTIONS_KEY] });
    await queryClient.invalidateQueries({ queryKey: [ACCOUNT_DETAIL_ACTIVITIES_KEY] });
    await queryClient.invalidateQueries({ queryKey: [ACCOUNT_ADJUSTMENT_HISTORY_KEY] });
    await queryClient.invalidateQueries({ queryKey: ["accountTransactions"] });
  };

  const localCacheQuery = useQuery({
    queryKey: ['accounts', 'local', spaceCode],
    queryFn: async () =>
      (await loadCachedAccountsResponse(spaceCode)) ?? null,
    enabled: Boolean(spaceCode),
    staleTime: Infinity,
    networkMode: "always",
  });

  const skipNetworkFetch = useSkipCachedNetworkFetch(localCacheQuery, spaceCode);

  const {
    data: accounts,
    isLoading,
    isError,
    error,
    refetch
  } = useQuery({
    queryKey: ['accounts', spaceCode || 'default'],
    queryFn: async () => {
      try {
        const response = await fetchAccounts(api);
        if (spaceCode) {
          void cacheAccountsResponse(spaceCode, response).then(() => {
            queryClient.setQueryData(
              ['accounts', 'local', spaceCode],
              response
            );
          });
        }
        return response;
      } catch (error) {
        if (spaceCode) {
          const cached = await loadCachedAccountsResponse(spaceCode);
          if (cached != null) {
            return cached;
          }
        }
        throw error;
      }
    },
    enabled: !!api && !!spaceCode && isAuthenticated && !skipNetworkFetch,
    placeholderData: localCacheQuery.data ?? undefined,
    staleTime: skipNetworkFetch ? Infinity : 5 * 60 * 1000,
    refetchOnMount: !skipNetworkFetch,
  });

  const accountsResponse = localCacheQuery.data ?? accounts;

  const createAccountMutation = useMutation({
    mutationFn: async (accountData: CreateAccountType) => {
      const cached = spaceCode
        ? await loadCachedAccountsResponse(spaceCode)
        : undefined;
      const spaceCurrency = readTotalsCurrency(cached) ?? "PHP";
      const result = await createAccountLocalFirst(
        api,
        {
          spaceId: spaceCode,
          data: accountData,
        },
        {
          queryClient,
          waitForSync: false,
          balanceCurrency: accountData.balanceCurrency ?? spaceCurrency,
        },
      );

      toast.success(`Account "${accountData.name}" created successfully`);

      void result.syncPromise
        .then(() => invalidateAccountQueries())
        .catch((error: unknown) => {
          console.error("Error creating account:", error);
          toast.error("Failed to create account. Please try again.");
        });

      return result;
    },
    networkMode: "always",
  });

  const updateAccountMutation = useMutation({
    mutationFn: async ({ accountId, updateData }: { accountId: string; updateData: UpdateAccountType }) => {
      return updateAccountLocalFirst(
        api,
        {
          spaceId: spaceCode,
          accountId,
          data: updateData,
        },
        { queryClient, waitForSync: false },
      );
    },
    networkMode: "always",
  });

  const deleteAccountMutation = useMutation({
    mutationFn: async (
      input: string | { accountId: string; removeTransactions?: boolean },
    ) => {
      const accountId = typeof input === "string" ? input : input.accountId;
      const removeTransactions =
        typeof input === "string" ? false : input.removeTransactions === true;
      const result = await deleteAccountLocalFirst(
        api,
        {
          spaceId: spaceCode,
          accountId,
          removeTransactions,
        },
        { queryClient, waitForSync: false },
      );

      void result.syncPromise.then((synced) => {
        void invalidateAccountQueries();

        if (
          synced.serverResponse
          && typeof synced.serverResponse === "object"
          && "success" in synced.serverResponse
          && synced.serverResponse.success === false
        ) {
          return synced.serverResponse;
        }

        return { success: true };
      });

      return { success: true, pendingSync: result.pendingSync };
    },
    networkMode: "always",
  });

  const adjustAccountBalanceMutation = useMutation({
    mutationFn: async ({ accountId, adjustmentData }: { accountId: string; adjustmentData: AdjustAccountBalanceType }) => {
      try {
        const response = await adjustAccountBalance(api, accountId, adjustmentData);
        await invalidateAccountQueries();
        await queryClient.invalidateQueries({ queryKey: ['transactions'] });
        await queryClient.invalidateQueries({ queryKey: ['filteredTransactions'] });
        return response;
      } catch (error: any) {
        console.error('Error adjusting account balance:', error);
        throw error;
      }
    },
  });

  const accountsList = useMemo(
    () => (accountsResponse ? extractAccountsFromResponse(accountsResponse) : []),
    [accountsResponse],
  );

  const getBalanceTotals = (): AccountBalanceTotals | null => {
    if (!accountsResponse) return null;

    const totals =
      accountsResponse.data?.balanceTotals ??
      accountsResponse.balanceTotals ??
      accountsResponse.data?.balance_totals ??
      accountsResponse.balance_totals;

    if (!totals) return null;

    return {
      total: Number(totals.total ?? 0),
      cashTotal: Number(totals.cashTotal ?? totals.cash_total ?? 0),
      payableTotal: Number(totals.payableTotal ?? totals.payable_total ?? 0),
      currency: totals.currency ?? "PHP",
    };
  };

  const getAccountCategoryOptions = (): { label: string; value: string }[] => {
    if (!accountsResponse) return [];
    
    if (accountsResponse.data?.accountCategoryOptions) {
      return accountsResponse.data.accountCategoryOptions;
    }
    if (accountsResponse.accountCategoryOptions) {
      return accountsResponse.accountCategoryOptions;
    }

    return Object.values(AccountCategory).map((value) => ({
      value,
      label: accountCategoryLabels[value],
    }));
  };

  const showLocalPlaceholder =
    Boolean(localCacheQuery.data) &&
    (isLoading || accountsResponse === undefined);

  return {
    accounts: accountsList,
    balanceTotals: getBalanceTotals(),
    accountCategoryOptions: getAccountCategoryOptions(),
    isLoading: skipNetworkFetch
      ? localCacheQuery.isLoading
      : (isLoading && !localCacheQuery.data),
    isShowingLocalCache: showLocalPlaceholder,
    isError,
    error,
    refetch,
    createAccount: createAccountMutation.mutateAsync,
    isCreating: createAccountMutation.isPending,
    updateAccount: updateAccountMutation.mutateAsync,
    isUpdating: updateAccountMutation.isPending,
    deleteAccount: deleteAccountMutation.mutateAsync,
    isDeleting: deleteAccountMutation.isPending,
    adjustAccountBalance: adjustAccountBalanceMutation.mutateAsync,
    isAdjusting: adjustAccountBalanceMutation.isPending,
  };
};
