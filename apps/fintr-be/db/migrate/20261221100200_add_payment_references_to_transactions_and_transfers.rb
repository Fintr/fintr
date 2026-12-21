# frozen_string_literal: true

class AddPaymentReferencesToTransactionsAndTransfers < ActiveRecord::Migration[8.1]
  def change
    add_column :transactions, :check_number, :string
    add_column :transactions, :check_bank, :string
    add_column :transactions, :check_date, :date
    add_column :transactions, :reference_number, :string

    add_column :transfers, :check_number, :string
    add_column :transfers, :check_bank, :string
    add_column :transfers, :check_date, :date
    add_column :transfers, :reference_number, :string

    add_index :transactions, :check_number
    add_index :transactions, :reference_number
    add_index :transfers, :check_number
    add_index :transfers, :reference_number
  end
end
