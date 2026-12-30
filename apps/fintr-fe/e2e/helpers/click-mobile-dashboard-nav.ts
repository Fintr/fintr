import type { Page } from "@playwright/test";

/**
 * Bottom-nav links call preventDefault() and update the URL with pushState.
 * Playwright's default click waits for a document navigation that never fires.
 */
export async function clickMobileDashboardNav(
  page: Page,
  testId: string,
  urlPattern?: RegExp,
): Promise<void> {
  const link = page.getByTestId(testId);
  await link.dispatchEvent("click");

  if (urlPattern) {
    await page.waitForURL(urlPattern, { timeout: 30_000 });
  }
}