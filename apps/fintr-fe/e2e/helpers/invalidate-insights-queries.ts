import type { Page } from "@playwright/test"

export async function invalidateInsightsQueries(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const hooks = window.__fintrE2e
    if (!hooks?.invalidateInsightsQueries) {
      throw new Error(
        "Fintr e2e hooks are not available (invalidateInsightsQueries)",
      )
    }

    await hooks.invalidateInsightsQueries()
  })
}