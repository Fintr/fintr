import type { Page } from "@playwright/test"

import type { IndexTransaction } from "../../src/types/transactionTypes"

export async function seedE2eLocalIndexTransactions(
  page: Page,
  spaceCode: string,
  transactions: IndexTransaction[],
): Promise<void> {
  await page.evaluate(
    async ({ sc, rows }) => {
      const hooks = window.__fintrE2e
      if (!hooks?.seedIndexTransactions) {
        throw new Error("Fintr e2e hooks are not available (seedIndexTransactions)")
      }

      await hooks.seedIndexTransactions(sc, rows)
    },
    { sc: spaceCode, rows: transactions },
  )
}