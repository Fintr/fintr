# frozen_string_literal: true

module Transactions
  module Serializers
    class FilteredTransactionsSerializer < Blueprinter::Base
      identifier :id

      fields :date,
             :description,
             :check_number,
             :check_bank,
             :check_date,
             :reference_number,
             :account_name,
             :category_name

      field :amount do |transaction|
        transaction.value.amount
      end

      field :balance do |transaction|
        transaction.balance.amount
      end

      field :type do |transaction|
        if transaction.type == "Transactions::Income"
          "income"
        elsif transaction.type == "Transactions::Expense"
          "expense"
        elsif transaction.type == "Transactions::Transfer"
          "transfer"
        end
      end

      field :has_loan_payment do |_transaction|
        false
      end
    end
  end
end
