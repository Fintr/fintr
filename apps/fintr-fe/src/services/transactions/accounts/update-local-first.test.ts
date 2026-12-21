import "fake-indexeddb/auto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetLocalDbForTests } from "@/lib/local-db";

import { cacheAccountsResponse } from "./local-cache";
import { rememberAccountIdRemap } from "./account-id-remap";

vi.mock("./mutation", () => ({
  updateAccount: vi.fn(),
}));

vi.mock("../relation-ids-local", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../relation-ids-local")>();
  return {
    ...actual,
    patchLinkedDataForAccountUpdate: vi.fn(
      actual.patchLinkedDataForAccountUpdate,
    ),
  };
});

import { updateAccount } from "./mutation";
import { patchLinkedDataForAccountUpdate } from "../relation-ids-local";
import { updateAccountLocalFirst } from "./update-local-first";

describe("updateAccountLocalFirst", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.mocked(updateAccount).mockResolvedValue({
      data: { id: "acc-server-1" },
    });
    vi.mocked(patchLinkedDataForAccountUpdate).mockReset();
  });

  afterEach(async () => {
    await resetLocalDbForTests();
    sessionStorage.clear();
  });

  it("updates the remapped server account when the caller still has the local id", async () => {
    await cacheAccountsResponse("space-a", {
      data: {
        accounts: [
          {
            id: "acc-server-1",
            name: "QA Checking",
            balance: "100",
            balanceCurrency: "PHP",
            accountCategory: "checking",
            accountNumber: "1234-5678-9012",
            accountHolderName: "Janelle Lim",
            accountBranch: "Makati",
          },
        ],
      },
    });
    rememberAccountIdRemap({
      localId: "local:cid-1",
      serverId: "acc-server-1",
    });

    await updateAccountLocalFirst(
      {} as never,
      {
        spaceId: "space-a",
        accountId: "local:cid-1",
        data: {
          name: "QA Checking",
          accountCategory: "checking",
          accountNumber: "1234-5678-9012",
          accountHolderName: "Janelle Lim",
          accountBranch: "BGC",
        },
      },
      { waitForSync: true },
    );

    expect(updateAccount).toHaveBeenCalledWith(
      {},
      "acc-server-1",
      expect.objectContaining({
        accountBranch: "BGC",
      }),
    );
  });

  it("starts the server update before linked transaction patching finishes", async () => {
    let releasePatch: (() => void) | undefined;
    vi.mocked(patchLinkedDataForAccountUpdate).mockImplementation(
      () =>
        new Promise((resolve) => {
          releasePatch = () => resolve(0);
        }),
    );

    await cacheAccountsResponse("space-a", {
      data: {
        accounts: [
          {
            id: "acc-server-1",
            name: "QA Checking",
            balance: "100",
            balanceCurrency: "PHP",
            accountCategory: "checking",
            accountNumber: "1234-5678-9012",
            accountHolderName: "Janelle Lim",
            accountBranch: "Makati",
          },
        ],
      },
    });

    const resultPromise = updateAccountLocalFirst(
      {} as never,
      {
        spaceId: "space-a",
        accountId: "acc-server-1",
        data: {
          name: "QA Checking",
          accountCategory: "checking",
          accountNumber: "1234-5678-9012",
          accountHolderName: "Janelle Lim",
          accountBranch: "BGC",
        },
      },
      { waitForSync: false },
    );

    await vi.waitFor(() => {
      expect(updateAccount).toHaveBeenCalledWith(
        {},
        "acc-server-1",
        expect.objectContaining({
          accountBranch: "BGC",
        }),
      );
    });

    releasePatch?.();
    await resultPromise;
  });
});
