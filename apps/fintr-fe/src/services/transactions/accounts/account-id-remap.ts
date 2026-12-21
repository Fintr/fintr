import type { Account } from "@/types/accountTypes";

const STORAGE_KEY = "fintr:account-id-remap";

type AccountIdRemapTable = Record<string, string>;

const readTable = (): AccountIdRemapTable => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return {};
    }

    return parsed as AccountIdRemapTable;
  } catch {
    return {};
  }
};

const writeTable = (table: AccountIdRemapTable): void => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(table));
  } catch {
    // sessionStorage can throw in private mode
  }
};

export const rememberAccountIdRemap = (params: {
  localId: string;
  serverId: string;
}): void => {
  const { localId, serverId } = params;
  if (!localId || !serverId || localId === serverId) {
    return;
  }

  writeTable({
    ...readTable(),
    [localId]: serverId,
  });
};

export const resolveAccountId = (accountId: string): string => {
  if (!accountId) {
    return accountId;
  }

  return readTable()[accountId] ?? accountId;
};

export const findAccountForDetail = (params: {
  accounts: Account[];
  accountId: string;
}): Account | null => {
  const { accounts, accountId } = params;
  const resolvedId = resolveAccountId(accountId);

  return (
    accounts.find((account) => account.id === accountId)
    ?? accounts.find((account) => account.id === resolvedId)
    ?? null
  );
};
