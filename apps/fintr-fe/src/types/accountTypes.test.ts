import { describe, expect, it } from "vitest";

import { AccountCategory, accountCategoryLabels } from "./accountTypes";

describe("AccountCategory", () => {
  it("includes Checking", () => {
    expect(AccountCategory.CHECKING).toBe("checking");
    expect(accountCategoryLabels[AccountCategory.CHECKING]).toBe("Checking");
  });
});
