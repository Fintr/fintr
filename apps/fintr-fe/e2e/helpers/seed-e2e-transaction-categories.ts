import type { Page } from "@playwright/test";

export async function seedE2eTransactionCategories(
  page: Page,
  spaceCode: string,
  payload: unknown,
): Promise<void> {
  await page.evaluate(
    async ({ sc, body }) => {
      const hooks = window.__fintrE2e;
      if (!hooks?.seedTransactionCategories) {
        throw new Error(
          "Fintr e2e hooks are not available (seedTransactionCategories)",
        );
      }

      await hooks.seedTransactionCategories(sc, body);
    },
    { sc: spaceCode, body: payload },
  );
}