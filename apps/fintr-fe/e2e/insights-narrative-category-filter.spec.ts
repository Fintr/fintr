import { test, expect, Page } from "@playwright/test";
import { buildDashboardApiJson } from "./helpers/dashboard-api-mock";
import { mockCommonDashboardApi } from "./helpers/mock-common-api";
import { setAuthStorageForE2e } from "./helpers/set-auth-storage";
import { seedE2eLocalIndexTransactions } from "./helpers/seed-e2e-local-transactions";
import { seedE2eTransactionCategories } from "./helpers/seed-e2e-transaction-categories";
import { invalidateInsightsQueries } from "./helpers/invalidate-insights-queries";
import { waitForDashboardShell } from "./helpers/wait-for-dashboard-shell";
import { enableE2eProAccessInBrowser } from "./helpers/enable-e2e-pro-access";

const MOCK_USER = {
  user_id: "e2e-narrative-filter-user",
  email: "e2e-narrative-filter@fintr.local",
  auth_id: "e2e-narrative-filter-auth",
  space_code: "TEST-SPACE-NARRATIVE-FILTER",
};

const PARENT_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY_NAME = "Subscriptions & Hobbies";

async function mockInsightsWithCategorySpike(page: Page) {
  await mockCommonDashboardApi(page, {
    spaceCode: MOCK_USER.space_code,
    monthlyExpenses: 0,
    pro: true,
  });

  await page.route("**/api/v1/transactions/categories**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          expenseCategories: [
            {
              id: PARENT_ID,
              name: CATEGORY_NAME,
              label: CATEGORY_NAME,
              categoryType: "expense",
              parentId: null,
              children: [],
            },
          ],
          incomeCategories: [],
        },
      }),
    });
  });

  await page.route("**/api/v1/dashboard*", async (route) => {
    const dashboardPayload = buildDashboardApiJson({ monthlyExpenses: 0 });
    dashboardPayload.data.dashboard.expenseCategoryOptions = [
      {
        id: PARENT_ID,
        name: "Subscriptions & Hobbies",
        label: "Subscriptions & Hobbies",
        parentId: null,
        children: [],
      },
    ];

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(dashboardPayload),
    });
  });

  await page.route("**/api/v1/insights**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }

    const url = new URL(route.request().url());
    const section = url.pathname.split("/").pop() || "insights";

    const narratives = {
      headline: { text: "You kept ₱1 this period.", sentiment: "positive" },
      metrics: [],
      insights: [
        {
          type: "category_trend",
          severity: "warning",
          title: "Subscriptions & Hobbies spending up",
          body: "Subscriptions & Hobbies is 37.14% higher than the prior period.",
          actionLabel: "Filter transactions",
          actionHref: "/dashboard?category=Subscriptions+%26+Hobbies",
        },
      ],
      dataQuality: {
        transactionCount: 10,
        categorizedPercent: "90%",
        completenessTier: "complete",
      },
    };

    let data: unknown = narratives;
    if (section === "narratives") {
      data = narratives;
    } else if (section === "summary") {
      data = { total_income: "100", total_expenses: "50", net_savings: "50" };
    } else if (section === "health_scores") {
      data = {
        savings_percentage: { percentage: "50%", score: 100 },
        debt_to_income_ratio: {
          percentage: "0%",
          score: 100,
          monthly_debt: "0",
        },
        budget_usage: { percentage: "0%", score: 100 },
        financial_health_score: "100%",
      };
    } else if (section === "expense_breakdown") {
      data = [];
    } else if (section === "weekly_spending") {
      data = [];
    } else if (section === "monthly_spending") {
      data = [];
    } else if (section === "account_breakdown") {
      data = { total_balance: "0", breakdown: [] };
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, message: "Success", data }),
    });
  });

  await page.route("**/api/v1/transactions**", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }

    const requestUrl = new URL(route.request().url());
    const categoryId = requestUrl.searchParams.get("categoryId");
    const categoryName = requestUrl.searchParams.get("categoryName");

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          transactions: [],
          pagination: { page: 1, limit: 50, totalPages: 1, totalCount: 0 },
          totals: null,
          _categoryId: categoryId,
          _categoryName: categoryName,
        },
      }),
    });
  });
}

async function seedNarrativeCategoryTree(page: Page) {
  await seedE2eTransactionCategories(page, MOCK_USER.space_code, {
    data: {
      expenseCategories: [
        {
          id: PARENT_ID,
          name: CATEGORY_NAME,
          label: CATEGORY_NAME,
          categoryType: "expense",
          parentId: null,
          children: [],
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          name: "Food",
          label: "Food",
          categoryType: "expense",
          parentId: null,
          children: [],
        },
      ],
      incomeCategories: [],
    },
  });
}

async function seedCategorySpikeTransactions(page: Page) {
  await seedE2eLocalIndexTransactions(page, MOCK_USER.space_code, [
    {
      id: "e2e-sub-hobby-nov",
      date: "2026-11-10",
      description: "Nov subscription",
      amount: 10_000,
      categoryName: CATEGORY_NAME,
      categoryId: PARENT_ID,
      fromAccountName: "Cash",
      toAccountName: "",
      type: "expense",
      inSeries: false,
      hasImage: false,
    },
    {
      id: "e2e-sub-hobby-dec",
      date: "2026-12-10",
      description: "Dec subscription",
      amount: 15_000,
      categoryName: CATEGORY_NAME,
      categoryId: PARENT_ID,
      fromAccountName: "Cash",
      toAccountName: "",
      type: "expense",
      inSeries: false,
      hasImage: false,
    },
    {
      id: "e2e-food-dec",
      date: "2026-12-12",
      description: "Dec lunch",
      amount: 500,
      categoryName: "Food",
      fromAccountName: "Cash",
      toAccountName: "",
      type: "expense",
      inSeries: false,
      hasImage: false,
    },
  ]);
}

async function setupAuth(page: Page) {
  await setAuthStorageForE2e(page, {
    spaceCode: MOCK_USER.space_code,
    email: MOCK_USER.email,
    sub: MOCK_USER.auth_id,
  });
}

test.describe("Insights narrative category filter link", () => {
  test.describe.configure({ timeout: 120_000 });

  test("category spike card links to transactions with encoded category param", async ({
    page,
  }) => {
    await mockInsightsWithCategorySpike(page);
    await setupAuth(page);

    await page.goto("/dashboard/insights", { waitUntil: "domcontentloaded" });
    await waitForDashboardShell(page);
    await enableE2eProAccessInBrowser(page);
    await seedNarrativeCategoryTree(page);
    await seedCategorySpikeTransactions(page);
    await invalidateInsightsQueries(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForDashboardShell(page);
    await invalidateInsightsQueries(page);

    await expect
      .poll(
        async () =>
          page.evaluate(
            (sc) => window.__fintrE2e?.debugInsightsNarrativeTitles(sc) ?? [],
            MOCK_USER.space_code,
          ),
        { timeout: 90_000 },
      )
      .toContain(`${CATEGORY_NAME} spending up`);

    const link = page.getByRole("link", { name: "Filter transactions" });
    await expect(link).toBeVisible({ timeout: 60_000 });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toHaveAttribute(
      "href",
      `/dashboard?category=${encodeURIComponent(CATEGORY_NAME)}`,
    );
  });

  test("dashboard reads category query param when loading transactions", async ({
    page,
  }) => {
    await mockInsightsWithCategorySpike(page);
    await setupAuth(page);

    await page.goto("/dashboard/home", { waitUntil: "domcontentloaded" });
    await waitForDashboardShell(page);
    await seedNarrativeCategoryTree(page);
    await seedCategorySpikeTransactions(page);
    await invalidateInsightsQueries(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForDashboardShell(page);

    await page.goto(
      "/dashboard?category=Subscriptions%20%26%20Hobbies",
      { waitUntil: "domcontentloaded" },
    );
    await waitForDashboardShell(page);

    await expect(page.getByRole("tab", { name: "Transactions", selected: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("All Transactions")).toBeVisible({
      timeout: 30_000,
    });

    await expect(page.getByText("Dec subscription")).toBeVisible({
      timeout: 30_000,
    });
    await expect
      .poll(async () => page.getByText("Dec lunch").count(), { timeout: 60_000 })
      .toBe(0);
  });
});
