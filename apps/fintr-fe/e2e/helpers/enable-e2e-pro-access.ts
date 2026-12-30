import type { Page } from "@playwright/test"

export async function enableE2eProAccessInBrowser(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__fintrE2e?.setProAccess(true)
  })
}