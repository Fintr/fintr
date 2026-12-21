# frozen_string_literal: true

class AddLoanCategoryToLoans < ActiveRecord::Migration[8.1]
  def change
    add_column :loans, :loan_category, :string
    add_index :loans, [:space_id, :loan_category]
  end
end
