import { afterEach, describe, expect, it } from "vitest";

import type { Account } from "@/types/accountTypes";

import {
  findAccountForDetail,
  rememberAccountIdRemap,
  resolveAccountId,
} from "./account-id-remap";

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

describe("account id remap", () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it("resolves a local account id to the server id after create sync", () => {
    rememberAccountIdRemap({
      localId: "local:cid-1",
      serverId: "acc-server-1",
    });

    expect(resolveAccountId("local:cid-1")).toBe("acc-server-1");
    expect(resolveAccountId("acc-server-1")).toBe("acc-server-1");
  });

  it("finds the remapped account when the detail URL still has the local id", () => {
    rememberAccountIdRemap({
      localId: "local:cid-1",
      serverId: "acc-server-1",
    });

    expect(
      findAccountForDetail({
        accounts: [checkingAccount("acc-server-1")],
        accountId: "local:cid-1",
      }),
    ).toMatchObject({
      id: "acc-server-1",
      accountBranch: "Makati",
    });
  });
});
