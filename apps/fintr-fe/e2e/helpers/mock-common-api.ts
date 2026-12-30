import type { Page } from "@playwright/test"

import {
  routeDashboardApi,
  type DashboardMockOverrides,
} from "./dashboard-api-mock"
import {
  buildE2eSpaceContext,
  buildE2eSpaceRecord,
  DEFAULT_E2E_SPACE_CODE,
  defaultE2eAccountsApiBody,
  defaultProAccessBody,
  e2eProAccessBody,
  minimalBootstrapPayload,
} from "./e2e-bootstrap-payload"
import { primeFintrE2eSession } from "./prime-fintr-e2e-session"
import { routeExchangeRatesApi } from "./route-exchange-rates-api"

const emptyListResponse = {
  status: 200 as const,
  contentType: "application/json",
  body: JSON.stringify({ success: true, data: [] }),
}

export async function mockCommonDashboardApi(
  page: Page,
  overrides?: DashboardMockOverrides & { spaceCode?: string; pro?: boolean },
): Promise<void> {
  const spaceCode = overrides?.spaceCode ?? DEFAULT_E2E_SPACE_CODE
  const proEnabled = overrides?.pro === true

  await primeFintrE2eSession(page, { spaceCode, pro: proEnabled })

  await page.route("**/api/v1/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: {} }),
    })
  })

  await page.route("**/api/v1/auth/private", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          spaceCode,
          isAdmin: false,
          onboardingStep: "completed",
          desktopTutorial: true,
          mobileTutorial: true,
        },
      }),
    })
  })

  await page.route("**/api/v1/spaces**", async (route) => {
    const url = route.request().url()
    const pathname = new URL(url).pathname

    if (/\/spaces\/[^/]+$/.test(pathname) && !url.includes("/sync/")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            space: buildE2eSpaceContext(spaceCode),
          },
        }),
      })
      return
    }

    if (url.includes("/sync/bootstrap")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: minimalBootstrapPayload(spaceCode),
        }),
      })
      return
    }

    if (url.includes("/sync/changes")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            changes: [],
            latestSeq: 1,
            hasMore: false,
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
          spaces: [buildE2eSpaceRecord(spaceCode)],
          current_space: buildE2eSpaceRecord(spaceCode),
        },
      }),
    })
  })

  await routeDashboardApi(page, overrides)

  await page.route("**/api/v1/monthly_financial_summaries**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          monthlyFinancialSummaries: [],
        },
      }),
    })
  })

  await page.route("**/api/v1/finance/pro_access**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(proEnabled ? e2eProAccessBody() : defaultProAccessBody()),
    })
  })

  await page.route("**/api/v1/finance/revenuecat_sync**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(defaultProAccessBody()),
    })
  })

  await routeExchangeRatesApi(page)

  await page.route("**/api/v1/transactions**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue()
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          transactions: [],
          pagination: { page: 1, limit: 50, totalPages: 1, totalCount: 0 },
          totals: null,
        },
      }),
    })
  })

  await page.route("**/api/v1/entities**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: {} }),
      })
      return
    }

    await route.fulfill(emptyListResponse)
  })

  await page.route("**/api/v1/transactions/categories**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [],
      }),
    })
  })

  await page.route("**/api/v1/transactions/tags**", async (route) => {
    await route.fulfill(emptyListResponse)
  })

  await page.route("**/api/v1/loans**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: {} }),
      })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          loans: [],
          pagination: {
            page: 1,
            limit: 20,
            totalPages: 0,
            totalCount: 0,
          },
        },
      }),
    })
  })

  await page.route("**/api/v1/transactions/accounts**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(defaultE2eAccountsApiBody()),
    })
  })

  await page.route("**/api/v1/insights**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue()
      return
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          summaryStructure: {
            totalIncome: "0",
            totalExpenses: "0",
            netSavings: "0",
          },
          healthScores: {
            savingsPercentage: { percentage: "10%", score: 10 },
            debtToIncomeRatio: {
              percentage: "0%",
              score: 100,
              monthlyDebt: "0",
            },
            budgetUsage: { percentage: "5%", score: 5 },
            financialHealthScore: "75%",
          },
          expenseBreakdown: [],
          weeklySpending: [],
          monthlySpending: [],
          accountBreakdown: {
            totalBalance: "0",
            breakdown: [],
          },
        },
      }),
    })
  })

  await page.route("**/api/v1/conversations**", async (route) => {
    await route.fulfill(emptyListResponse)
  })

  await page.route("**/api/v1/ai**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { usage: 0, limit: 100 },
      }),
    })
  })

  await page.route("**/api/v1/cache_version", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { cacheVersion: "e2e", updatedAt: null },
      }),
    })
  })

  await page.route("**/api/v1/product_pulse**", async (route) => {
    await route.fulfill(emptyListResponse)
  })

  await page.route("**/api/v1/gamification**", async (route) => {
    await route.fulfill(emptyListResponse)
  })

  await page.route("**/api/v1/budgets**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: {} }),
      })
      return
    }

    await route.fulfill(emptyListResponse)
  })
}