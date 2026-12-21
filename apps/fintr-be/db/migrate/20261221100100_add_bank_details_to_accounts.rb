# frozen_string_literal: true

class AddBankDetailsToAccounts < ActiveRecord::Migration[8.1]
  def change
    add_column :accounts, :account_number, :string
    add_column :accounts, :account_holder_name, :string
    add_column :accounts, :account_branch, :string
  end
end
