"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { buildOfflineNarratives } from "@/services/insights/offline-narratives";
import { writeCachedProAccess } from "@/services/finance/pro-access";
import {
  loadCachedTransactionsInRange,
  upsertLocalIndexTransaction,
} from "@/services/transactions/local-cache";
import { cacheTransactionCategoriesResponse } from "@/services/transactions/categories/local-cache";
import { getCurrentMonthDates } from "@/utils/dateUtils";
import type { IndexTransaction } from "@/types/transactionTypes";

declare global {
  interface Window {
    __fintrE2e?: {
      showToast: (message: string) => void;
      seedIndexTransactions: (
        spaceCode: string,
        transactions: IndexTransaction[],
      ) => Promise<void>;
      setProAccess: (pro: boolean) => void;
      invalidateInsightsQueries: () => Promise<void>;
      debugInsightsNarrativeTitles: (spaceCode: string) => Promise<string[]>;
      seedTransactionCategories: (
        spaceCode: string,
        payload: unknown,
      ) => Promise<void>;
    };
  }
}

const e2eHooksEnabled = (): boolean =>
  process.env.NODE_ENV === "development"
  || process.env.NEXT_PUBLIC_E2E_SKIP_OFFLINE_IMPORT === "true";

/**
 * Development-only hooks for Playwright e2e tests.
 */
export function E2eTestHooks() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!e2eHooksEnabled()) {
      return;
    }

    window.__fintrE2e = {
      showToast: (message: string) => {
        toast.success(message, { id: "e2e-test-toast" });
      },
      seedIndexTransactions: async (spaceCode, transactions) => {
        for (const transaction of transactions) {
          await upsertLocalIndexTransaction(spaceCode, transaction);
        }

        await queryClient.invalidateQueries({
          queryKey: ["insights"],
        });
        await queryClient.invalidateQueries({
          queryKey: ["transactions"],
        });
      },
      setProAccess: (pro: boolean) => {
        writeCachedProAccess({
          pro,
          source: pro ? "admin" : "none",
          appUserId: null,
          trialEndsAt: null,
          trialDaysRemaining: pro ? 0 : 0,
          proExpiresAt: null,
          grantNotice: null,
          features: [],
        });
      },
      invalidateInsightsQueries: async () => {
        await queryClient.invalidateQueries({
          queryKey: ["insights"],
        });
      },
      seedTransactionCategories: async (spaceCode, payload) => {
        await cacheTransactionCategoriesResponse(spaceCode, payload);
        await queryClient.invalidateQueries({
          queryKey: ["transactionCategories"],
        });
      },
      debugInsightsNarrativeTitles: async (spaceCode: string) => {
        const { firstDay: startDate, lastDay: endDate } = getCurrentMonthDates();
        const currentRows = await loadCachedTransactionsInRange(
          spaceCode,
          startDate,
          endDate,
        );
        const expenses = currentRows
          .filter((row) => row.type === "expense")
          .reduce((sum, row) => sum + Math.abs(Number(row.amount) || 0), 0);

        const narratives = await buildOfflineNarratives({
          spaceCode,
          startDate,
          endDate,
          summary: {
            totalIncome: 0,
            totalExpenses: expenses,
            netSavings: -expenses,
          },
          currency: "PHP",
          isBusiness: false,
        });

        return narratives.insights.map((insight) => insight.title);
      },
    };

    return () => {
      delete window.__fintrE2e;
    };
  }, [queryClient]);

  return null;
}