import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryTypeEnum } from "@/types/categoryTypes";

import CategoryCreationForm from "./CategoryCreationForm";

vi.mock("@/hooks/async/useTransactionCategories", () => ({
  useTransactionCategories: () => ({
    createCategoryMutation: {
      mutateAsync: vi.fn(),
      isPending: false,
    },
  }),
}));

describe("CategoryCreationForm", () => {
  it("focuses the category name field so typing can start immediately", () => {
    render(
      <CategoryCreationForm
        categoryType={CategoryTypeEnum.EXPENSE}
        onSuccess={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Category Name")).toHaveFocus();
  });
});
