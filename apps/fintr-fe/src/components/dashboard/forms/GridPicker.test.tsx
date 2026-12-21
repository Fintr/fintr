import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider as JotaiProvider } from "jotai";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CategoryTypeEnum } from "@/types/categoryTypes";

import GridPicker from "./GridPicker";

const { mockCachedAccounts } = vi.hoisted(() => ({
  mockCachedAccounts: vi.fn(() => [
    {
      id: "acc-eastwest",
      name: "EastWest",
      balance: "569889.23",
      balanceCurrency: "PHP",
      accountCategory: "debit",
    },
  ]),
}));

vi.mock("@/hooks/useAuthApi", () => ({
  useAuthApi: () => ({
    api: {},
    isAuthenticated: true,
  }),
}));

vi.mock("@/hooks/useLocalStorage", () => ({
  useLocalStorage: () => ["space-a", vi.fn()],
}));

vi.mock("@/hooks/async/useAccounts", () => ({
  useAccounts: () => ({
    accounts: mockCachedAccounts(),
  }),
}));

vi.mock("@/hooks/async/useTransactionCategories", () => ({
  useTransactionCategories: () => ({
    createCategoryMutation: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

const renderPicker = (
  accounts: Array<{
    label: string;
    value: string;
    currency?: string;
    accountCategory?: string;
    balance?: string | number;
  }> = [
    {
      label: "EastWest",
      value: "EastWest",
      currency: "PHP",
      accountCategory: "debit",
      balance: -24430110.77,
    },
  ],
) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <JotaiProvider>
        <GridPicker
          pickerKind="account"
          label="Account"
          value=""
          onChange={() => undefined}
          open
          hideTrigger
          accounts={accounts}
        />
      </JotaiProvider>
    </QueryClientProvider>,
  );
};

describe("GridPicker account balances", () => {
  beforeEach(() => {
    mockCachedAccounts.mockReturnValue([
      {
        id: "acc-eastwest",
        name: "EastWest",
        balance: "569889.23",
        balanceCurrency: "PHP",
        accountCategory: "debit",
      },
    ]);
  });

  it("shows the accounts-list balance instead of a stale dashboard-shell balance", () => {
    renderPicker();

    expect(screen.getByText("₱569,889.23")).toBeInTheDocument();
    expect(screen.queryByText(/-₱24,430,110.77/)).not.toBeInTheDocument();
  });
});

describe("GridPicker account search", () => {
  beforeEach(() => {
    mockCachedAccounts.mockReturnValue([
      {
        id: "acc-cash",
        name: "Cash",
        balance: "1000",
        balanceCurrency: "PHP",
        accountCategory: "cash",
      },
      {
        id: "acc-pnb",
        name: "PNB Checking",
        balance: "5000",
        balanceCurrency: "PHP",
        accountCategory: "checking",
        accountNumber: "1234-5678-9012",
      },
    ]);
  });

  it("finds an account by account number even when picker options omit the number", async () => {
    const user = userEvent.setup();
    renderPicker([
      {
        label: "Cash",
        value: "Cash",
        currency: "PHP",
        accountCategory: "cash",
        balance: "1000",
      },
      {
        label: "PNB Checking",
        value: "PNB Checking",
        currency: "PHP",
        accountCategory: "checking",
        balance: "5000",
      },
    ]);

    await user.type(screen.getByTestId("account-picker-search"), "1234-5678");

    await waitFor(() => {
      expect(screen.getByText("PNB Checking")).toBeInTheDocument();
      expect(screen.queryByText("Cash")).not.toBeInTheDocument();
    });
  });

  it("finds an account when the typed number omits dashes", async () => {
    const user = userEvent.setup();
    renderPicker([
      {
        label: "Cash",
        value: "Cash",
        currency: "PHP",
        accountCategory: "cash",
        balance: "1000",
      },
      {
        label: "PNB Checking",
        value: "PNB Checking",
        currency: "PHP",
        accountCategory: "checking",
        balance: "5000",
      },
    ]);

    await user.type(screen.getByTestId("account-picker-search"), "12345678");

    await waitFor(() => {
      expect(screen.getByText("PNB Checking")).toBeInTheDocument();
      expect(screen.queryByText("Cash")).not.toBeInTheDocument();
    });
  });
});

describe("GridPicker sheet panel", () => {
  it("keeps the panel on its own compositing layer so the slide-in does not blip on finish", () => {
    renderPicker();

    expect(screen.getByRole("dialog")).toHaveClass("will-change-transform");
  });
});

const renderCategoryPicker = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <JotaiProvider>
        <GridPicker
          pickerKind="category"
          label="Category"
          value=""
          onChange={() => undefined}
          open
          hideTrigger
          categoryType={CategoryTypeEnum.EXPENSE}
          categories={[
            {
              id: "cat-food",
              label: "Food",
              value: "Food",
              name: "Food",
              parentId: null,
            },
          ]}
        />
      </JotaiProvider>
    </QueryClientProvider>,
  );
};

describe("GridPicker category create", () => {
  it("uses a plus icon for adding a category", () => {
    renderCategoryPicker();

    const addButton = screen.getByRole("button", { name: "Add new category" });
    expect(addButton.querySelector(".lucide-plus")).not.toBeNull();
    expect(addButton.querySelector(".lucide-pencil")).toBeNull();
  });

  it("focuses the new category name field after opening add", async () => {
    const user = userEvent.setup();
    renderCategoryPicker();

    await user.click(screen.getByRole("button", { name: "Add new category" }));

    expect(screen.getByLabelText("Category Name")).toHaveFocus();
  });
});
