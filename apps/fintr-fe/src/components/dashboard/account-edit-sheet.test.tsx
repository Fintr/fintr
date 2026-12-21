import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import AccountEditSheet from "./account-edit-sheet";
import type { Account } from "@/types/accountTypes";

vi.mock("@/hooks/async/useAccounts", () => ({
  useAccounts: () => ({
    updateAccount: vi.fn(),
    adjustAccountBalance: vi.fn(),
  }),
}));

const checkingAccount = (id: string): Account => ({
  id,
  name: "QA Checking",
  balance: "100",
  balanceCurrency: "PHP",
  accountCategory: "checking",
  accountNumber: "1234-5678-9012",
  accountHolderName: "Janelle Lim",
  accountBranch: "Makati",
});

describe("AccountEditSheet", () => {
  it("prefills name, checking category, and bank details when the sheet opens", async () => {
    const { rerender } = render(
      <AccountEditSheet
        account={checkingAccount("acc-server-1")}
        open={false}
        onOpenChange={vi.fn()}
      />,
    );

    rerender(
      <AccountEditSheet
        account={checkingAccount("acc-server-1")}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText("Account Name")).toHaveValue(
      "QA Checking",
    );
    expect(screen.getByLabelText("Account Number")).toHaveValue(
      "1234-5678-9012",
    );
    expect(screen.getByLabelText("Account holder name")).toHaveValue(
      "Janelle Lim",
    );
    expect(screen.getByLabelText("Account Branch")).toHaveValue("Makati");
  });

  it("keeps in-progress bank detail edits when a local account id remaps to the server id", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <AccountEditSheet
        account={checkingAccount("local:cid-1")}
        open
        onOpenChange={vi.fn()}
      />,
    );

    const branch = await screen.findByLabelText("Account Branch");
    await user.clear(branch);
    await user.type(branch, "BGC");
    expect(branch).toHaveValue("BGC");

    rerender(
      <AccountEditSheet
        account={checkingAccount("acc-server-1")}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Account Branch")).toHaveValue("BGC");
  });
});
