import { describe, expect, it } from "vitest";

import { CombinedTransactionTypeEnum } from "@/types/transactionTypes";

import { transactionMatchesListFilter } from "./transactionListFilter";

const baseFilter = {
  categories: [],
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  minAmount: "",
  maxAmount: "",
  searchQuery: "",
  accountNames: [],
  tagIds: [],
  entryType: "all" as const,
};

const expense = {
  id: "txn-1",
  date: "2026-06-01",
  description: "Office supplies",
  amount: 100,
  categoryName: "Office",
  fromAccountName: "PNB Checking",
  toAccountName: "",
  type: CombinedTransactionTypeEnum.EXPENSE,
  inSeries: false,
  hasImage: false,
  checkNumber: "001245",
  checkBank: "PNB",
  referenceNumber: "REF-88",
};

describe("transactionMatchesListFilter search", () => {
  it("matches a searchable check number", () => {
    expect(
      transactionMatchesListFilter(expense, {
        ...baseFilter,
        searchQuery: "001245",
      }),
    ).toBe(true);
  });

  it("matches a reference number", () => {
    expect(
      transactionMatchesListFilter(expense, {
        ...baseFilter,
        searchQuery: "ref-88",
      }),
    ).toBe(true);
  });
});
