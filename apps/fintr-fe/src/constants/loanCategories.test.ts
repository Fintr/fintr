import { describe, expect, it } from "vitest";

import {
  formatLoanCategoryLabel,
  LOAN_CATEGORIES,
} from "./loanCategories";

describe("loanCategories", () => {
  it("includes auto, personal, housing, and business", () => {
    expect(LOAN_CATEGORIES).toEqual([
      "auto",
      "personal",
      "housing",
      "business",
      "student",
      "other",
    ]);
  });

  it("formats housing as Housing / Mortgage Loan", () => {
    expect(formatLoanCategoryLabel("housing")).toBe(
      "Housing / Mortgage Loan",
    );
  });

  it("returns null for unknown categories", () => {
    expect(formatLoanCategoryLabel("borrowed")).toBeNull();
  });
});
