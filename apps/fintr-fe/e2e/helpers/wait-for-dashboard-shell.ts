import { expect, type Page } from "@playwright/test"

export async function waitForDashboardShell(page: Page): Promise<void> {
  const loadingScreen = page.getByTestId("app-loading-screen")
  const offlineSyncScreen = page.getByTestId("offline-sync-screen")

  await expect(offlineSyncScreen).toBeHidden({
    timeout: 90_000,
  })
  await expect(loadingScreen).toBeHidden({
    timeout: 90_000,
  })

  const viewport = page.viewportSize()
  const isMobileLayout = Boolean(viewport && viewport.width < 768)

  if (isMobileLayout) {
    await expect(page.getByTestId("mobile-nav-transactions")).toBeVisible({
      timeout: 30_000,
    })
    return
  }

  await expect(
    page.locator('[data-tutorial-target="add-transaction-button"]'),
  ).toBeVisible({
    timeout: 30_000,
  })
}