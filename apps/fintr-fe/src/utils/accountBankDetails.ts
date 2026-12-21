import type { Account } from "@/types/accountTypes";

export const formatAccountBankDetailsLine = (
  account: Pick<
    Account,
    "accountNumber" | "accountHolderName" | "accountBranch"
  >,
): string | null => {
  const parts = [
    account.accountNumber?.trim(),
    account.accountHolderName?.trim(),
    account.accountBranch?.trim(),
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(" · ") : null;
};
