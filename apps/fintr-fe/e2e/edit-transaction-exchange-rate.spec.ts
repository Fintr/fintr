import { test, expect, Page } from "@playwright/test"
import { buildDashboardApiJson } from "./helpers/dashboard-api-mock"
import { mockCommonDashboardApi } from "./helpers/mock-common-api"
import { setAuthStorageForE2e } from "./helpers/set-auth-storage"
import { seedE2eLocalIndexTransactions } from "./helpers/seed-e2e-local-transactions"
import { waitForDashboardShell } from "./helpers/wait-for-dashboard-shell"

const MOCK_USER = {
  space_code: "TEST-SPACE-FX-EDIT",
}

type StoredTransaction = {
  id: string
  amount: number
  originalAmount: number
  originalCurrency: string
  exchangeRate: number
  exchangeRateSource: string
  note: string
  categoryName: string
  accountName: string
  date: string
}

function buildTransactionDetail(txn: StoredTransaction) {
  return {
    id: txn.id,
    amount: txn.amount,
    amountCurrency: "PHP",
    originalDisplayAmount: txn.originalAmount,
    originalDisplayCurrency: txn.originalCurrency,
    description: txn.note,
    categoryName: txn.categoryName,
    accountName: txn.accountName,
    transactionDate: txn.date,
    date: txn.date,
    scheduleType: "one_time",
    transactionType: "expense",
    type: "expense",
    hasCurrencyConversion: true,
    currencyConversion: {
      originalAmount: txn.originalAmount,
      originalCurrency: txn.originalCurrency,
      convertedAmount: txn.amount,
      convertedCurrency: "PHP",
      exchangeRate: txn.exchangeRate,
      source: txn.exchangeRateSource,
    },
  }
}

function buildIndexRow(txn: StoredTransaction) {
  return {
    id: txn.id,
    date: txn.date,
    description: txn.note,
    amount: txn.amount,
    amountCurrency: "PHP",
    categoryName: txn.categoryName,
    fromAccountName: txn.accountName,
    toAccountName: "",
    type: "expense",
    inSeries: false,
    hasImage: false,
  }
}

async function mockExchangeRateEditFlow(
  page: Page,
  transactions: StoredTransaction[],
  onUpdate?: (payload: Record<string, unknown>) => void,
) {
  const dashboard = buildDashboardApiJson({ monthlyExpenses: 0 })
  dashboard.data.dashboard.accountOptions = [
    { label: "GCash", value: "GCash", currency: "PHP" },
  ]
  dashboard.data.dashboard.expenseCategoryOptions = [
    {
      id: "cat-food",
      label: "Food",
      value: "cat-food",
      name: "Food",
      parentId: null,
      children: [],
    },
  ]

  await mockCommonDashboardApi(page, {
    monthlyExpenses: 0,
    spaceCode: MOCK_USER.space_code,
  })

  await page.route("**/api/v1/transactions/categories**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          expenseCategories: [
            {
              id: "cat-food",
              name: "Food",
              label: "Food",
              categoryType: "expense",
              parentId: null,
              children: [],
            },
          ],
          incomeCategories: [],
        },
      }),
    })
  })

  await page.route("**/api/v1/dashboard*", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(dashboard),
    })
  })

  await page.route("**/api/v1/exchange_rates/**", async (route) => {
    const url = new URL(route.request().url())

    if (url.pathname.endsWith("/current")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            rate: 82.952,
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
        data: {
          rates: [{ rate: 1, usedAt: "2026-07-19T00:00:00.000Z" }],
          source: "recent",
        },
      }),
    })
  })

  await page.route("**/api/v1/transactions**", async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const pathname = url.pathname

    if (method === "POST" && pathname.endsWith("/transactions")) {
      const body = route.request().postDataJSON() as Record<string, unknown>
      const exchangeRate = Number(body.exchange_rate ?? body.exchangeRate ?? 1)
      const originalAmount = Number(body.amount ?? 0)
      const bookedAmount = Math.round(originalAmount * exchangeRate * 100) / 100

      const txn: StoredTransaction = {
        id: `txn-${Date.now()}`,
        amount: bookedAmount,
        originalAmount,
        originalCurrency: String(body.original_currency ?? body.originalCurrency ?? "GBP"),
        exchangeRate,
        exchangeRateSource: String(body.exchange_rate_source ?? body.exchangeRateSource ?? "manual"),
        note: String(body.description ?? ""),
        categoryName: String(body.category_name ?? body.categoryName ?? "Food"),
        accountName: String(body.account_name ?? body.accountName ?? "GCash"),
        date: String(body.date ?? body.transaction_date ?? "2026-07-19"),
      }

      transactions.push(txn)

      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ data: buildTransactionDetail(txn) }),
      })
      return
    }

    const detailMatch = pathname.match(/\/transactions\/([^/]+)$/)
    if (detailMatch && method === "GET") {
      const txn = transactions.find((item) => item.id === detailMatch[1])
      if (txn || detailMatch[1] === "tx-gbp-coffee-e2e") {
        const detailTxn =
          txn
          ?? {
              id: "tx-gbp-coffee-e2e",
              amount: 100,
              originalAmount: 100,
              originalCurrency: "GBP",
              exchangeRate: 1,
              exchangeRateSource: "manual",
              note: "GBP coffee expense",
              categoryName: "Food",
              accountName: "GCash",
              date: "2026-12-15",
            }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            data: buildTransactionDetail(detailTxn),
          }),
        })
        return
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: null }),
      })
      return
    }

    if (detailMatch && method === "PUT") {
      const body = route.request().postDataJSON() as Record<string, unknown>
      onUpdate?.(body)
      let txn = transactions.find((item) => item.id === detailMatch[1])

      if (!txn && detailMatch[1] === "tx-gbp-coffee-e2e") {
        txn = {
          id: "tx-gbp-coffee-e2e",
          amount: 100,
          originalAmount: 100,
          originalCurrency: "GBP",
          exchangeRate: 1,
          exchangeRateSource: "manual",
          note: "GBP coffee expense",
          categoryName: "Food",
          accountName: "GCash",
          date: "2026-12-15",
        }
        transactions.push(txn)
      }

      if (!txn) {
        await route.fulfill({ status: 404, body: JSON.stringify({ error: "not found" }) })
        return
      }

      const exchangeRate = Number(body.exchange_rate ?? body.exchangeRate ?? txn.exchangeRate)
      const originalAmount = Number(body.amount ?? txn.originalAmount)
      txn.originalAmount = originalAmount
      txn.exchangeRate = exchangeRate
      txn.exchangeRateSource = String(
        body.exchange_rate_source ?? body.exchangeRateSource ?? txn.exchangeRateSource,
      )
      txn.amount = Math.round(originalAmount * exchangeRate * 100) / 100
      txn.note = String(body.description ?? txn.note)

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: buildTransactionDetail(txn) }),
      })
      return
    }

    if (method === "GET" && pathname.endsWith("/transactions")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            transactions: transactions.map(buildIndexRow),
            pagination: {
              page: 1,
              limit: 50,
              totalPages: 1,
              totalCount: transactions.length,
            },
            totals: null,
          },
        }),
      })
      return
    }

    await route.continue()
  })
}

async function setupAuth(page: Page) {
  await setAuthStorageForE2e(page, { spaceCode: MOCK_USER.space_code })
}

async function openAddTransaction(page: Page) {
  const viewport = page.viewportSize()
  const useMobileEntry = viewport != null && viewport.width < 768

  if (useMobileEntry) {
    const mobileFab = page.locator('[data-tutorial-target="mobile-add-button"]')
    await expect(mobileFab).toBeVisible({ timeout: 30_000 })
    await mobileFab.click()
    const mobileAdd = page.locator('[data-tutorial-target="mobile-add-transaction"]')
    await expect(mobileAdd).toBeVisible({ timeout: 5000 })
    await mobileAdd.dispatchEvent("pointerdown")
    await page.waitForTimeout(250)
    return
  }

  const addButton = page.locator('[data-tutorial-target="add-transaction-button"]')
  await expect(addButton).toBeVisible({ timeout: 30_000 })
  await addButton.click()
  await expect(page.getByRole("heading", { name: "Add Transaction" })).toBeVisible({
    timeout: 10_000,
  })
}

async function selectAmountCurrency(page: Page, currencyCode: string) {
  const trigger = page.locator('button[aria-label="Amount currency"]')
  await expect(trigger).toBeVisible({ timeout: 15_000 })
  await trigger.click()
  const search = page.getByPlaceholder("Search currency")
  await expect(search).toBeVisible({ timeout: 15_000 })
  await search.fill(currencyCode)
  await page
    .getByRole("button", { name: new RegExp(`^${currencyCode}\\b`, "i") })
    .first()
    .click()
}

async function applyManualExchangeRate(page: Page, rate: string) {
  await page.getByRole("button", { name: "Exchange rate options" }).click()
  const rateSheet = page.getByRole("dialog").last()
  const manualRateInput = rateSheet.getByPlaceholder(/PHP per 1 GBP/i)
  await expect(manualRateInput).toBeVisible({ timeout: 5_000 })
  await manualRateInput.fill(rate)
  await rateSheet.getByRole("button", { name: /Applied|Apply/i }).last().click()
  await expect(page.getByRole("button", { name: "Update Expense" })).toBeVisible({
    timeout: 15_000,
  })
}

async function selectGridPickerValue(page: Page, triggerId: string, label: string) {
  const trigger = page.locator(`#${triggerId}`)
  await trigger.scrollIntoViewIfNeeded()
  await expect(trigger).toBeVisible({ timeout: 15_000 })
  await trigger.click()
  const accountSearch = page.getByPlaceholder("Search accounts…")
  const categorySearch = page.getByPlaceholder("Search categories…")
  if (await accountSearch.isVisible().catch(() => false)) {
    await expect(accountSearch).toBeVisible({ timeout: 15_000 })
  } else if (await categorySearch.isVisible().catch(() => false)) {
    await expect(categorySearch).toBeVisible({ timeout: 15_000 })
    await categorySearch.fill(label)
  }
  await page
    .getByRole("button", { name: new RegExp(`^${label}\\b`) })
    .first()
    .click()
}

test.describe("Edit transaction exchange rate", () => {
  test.describe.configure({ timeout: 90_000 })
  test.use({ viewport: { width: 1280, height: 900 } })

  test("updates booked PHP amount when exchange rate changes on edit", async ({ page }) => {
    const transactions: StoredTransaction[] = []
    let updatePayload: Record<string, unknown> | null = null

    await mockExchangeRateEditFlow(page, transactions, (payload) => {
      updatePayload = payload
    })

    await setupAuth(page)
    await page.goto("/dashboard/", { waitUntil: "domcontentloaded" })
    await waitForDashboardShell(page)

    const localTxnId = "tx-gbp-coffee-e2e"
    await seedE2eLocalIndexTransactions(page, MOCK_USER.space_code, [
      {
        id: localTxnId,
        date: "2026-12-15",
        description: "GBP coffee expense",
        amount: 100,
        amountCurrency: "PHP",
        bookedAmount: 100,
        bookedAmountCurrency: "GBP",
        categoryName: "Food",
        fromAccountName: "GCash",
        toAccountName: "",
        type: "expense",
        inSeries: false,
        hasImage: false,
        currencyConversion: {
          originalAmount: 100,
          originalCurrency: "GBP",
          convertedAmount: 100,
          convertedCurrency: "PHP",
          exchangeRate: 1,
          source: "manual",
        },
      },
    ])
    await page.reload({ waitUntil: "domcontentloaded" })
    await waitForDashboardShell(page)

    await expect(page.getByText("₱100.00").first()).toBeVisible({ timeout: 30_000 })

    await page.getByText("GBP coffee expense").click()
    await page.getByRole("button", { name: "Edit" }).click()
    await expect(page.getByRole("heading", { name: /GBP 100/ })).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.locator("#amount")).toHaveValue("100")

    await applyManualExchangeRate(page, "80")

    await page.getByRole("button", { name: "Update Expense" }).click()
    await expect(page.getByRole("heading", { name: /GBP 100/ })).toBeHidden({
      timeout: 10_000,
    })

    expect(updatePayload).not.toBeNull()
    expect(Number(updatePayload?.exchange_rate ?? updatePayload?.exchangeRate)).toBe(80)
    expect(Number(updatePayload?.amount)).toBe(100)

    await expect(page.getByText("₱8,000.00").first()).toBeVisible({ timeout: 10_000 })

    await page.reload({ waitUntil: "domcontentloaded" })
    await expect(page.getByText("₱8,000.00").first()).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText("₱100.00")).toHaveCount(0)
  })
})
