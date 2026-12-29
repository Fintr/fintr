import type { Page } from "@playwright/test"

const DEFAULT_RATE = 58.5

export async function routeExchangeRatesApi(
  page: Page,
  options?: { defaultRate?: number },
): Promise<void> {
  const defaultRate = options?.defaultRate ?? DEFAULT_RATE

  await page.route("**/api/v1/exchange_rates/**", async (route) => {
    const method = route.request().method()
    const url = new URL(route.request().url())

    if (method === "POST" && url.pathname.endsWith("/batch")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            rates: [],
          },
        }),
      })
      return
    }

    if (method !== "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: {} }),
      })
      return
    }

    if (url.pathname.endsWith("/current")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            rate: defaultRate,
            from_currency: url.searchParams.get("from_currency"),
            to_currency: url.searchParams.get("to_currency"),
            source: "api",
          },
        }),
      })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          rates: [{ rate: defaultRate, usedAt: "2026-01-01T00:00:00.000Z" }],
          source: "recent",
        },
      }),
    })
  })
}