export const LOAN_CATEGORIES = [
  "auto",
  "personal",
  "housing",
  "business",
  "student",
  "other",
] as const;

export type LoanCategory = (typeof LOAN_CATEGORIES)[number];

export const loanCategoryLabels: Record<LoanCategory, string> = {
  auto: "Auto Loan",
  personal: "Personal Loan",
  housing: "Housing / Mortgage Loan",
  business: "Business Loan",
  student: "Student Loan",
  other: "Other",
};

export const isLoanCategory = (value: string): value is LoanCategory =>
  (LOAN_CATEGORIES as readonly string[]).includes(value);

export const formatLoanCategoryLabel = (
  value?: string | null,
): string | null => {
  if (!value || !isLoanCategory(value)) {
    return null;
  }
  return loanCategoryLabels[value];
};
