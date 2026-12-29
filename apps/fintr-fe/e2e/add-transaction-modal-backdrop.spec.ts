import { test, expect } from "@playwright/test"
import { mockCommonDashboardApi } from "./helpers/mock-common-api"
import { setAuthStorageForE2e } from "./helpers/set-auth-storage"
import { waitForDashboardShell } from "./helpers/wait-for-dashboard-shell"

test.describe("Add Transaction modal backdrop", () => {
  test("closes when clicking the dimmed backdrop (desktop)", async ({ page }) => {
    await setAuthStorageForE2e(page)
    await mockCommonDashboardApi(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/dashboard/")
    await page.waitForLoadState("domcontentloaded")
    await waitForDashboardShell(page)

    const addButton = page.locator('[data-tutorial-target="add-transaction-button"]')
    await expect(addButton).toBeVisible({ timeout: 15000 })
    await addButton.click()

    const modalTitle = page.getByRole("heading", { name: "Add Transaction" })
    await expect(modalTitle).toBeVisible({ timeout: 10000 })

    const modalContent = page.locator("[data-modal-content]")
    await expect(modalContent).toBeVisible()

    await page.waitForTimeout(600)

    const overlay = page
      .locator("div.fixed")
      .filter({ has: page.getByTestId("custom-modal-backdrop") })
      .first()
    await overlay.click({ position: { x: 12, y: 12 } })

    await expect(modalTitle).toBeHidden({ timeout: 5000 })
  })
})
