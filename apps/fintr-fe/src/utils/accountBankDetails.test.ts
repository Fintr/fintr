import { describe, expect, it } from "vitest";

import { formatAccountBankDetailsLine } from "./accountBankDetails";

describe("formatAccountBankDetailsLine", () => {
  it("joins account number, holder name, and branch", () => {
    expect(
      formatAccountBankDetailsLine({
        accountNumber: "1234-5678",
        accountHolderName: "Janelle Lim",
        accountBranch: "Makati",
      }),
    ).toBe("1234-5678 · Janelle Lim · Makati");
  });

  it("returns null when bank details are empty", () => {
    expect(
      formatAccountBankDetailsLine({
        accountNumber: "  ",
        accountHolderName: "",
        accountBranch: null,
      }),
    ).toBeNull();
  });
});
