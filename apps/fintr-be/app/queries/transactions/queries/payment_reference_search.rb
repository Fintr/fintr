# frozen_string_literal: true

module Transactions
  module Queries
    module PaymentReferenceSearch
      module_function

      def combined_sql
        <<~SQL.squish
          EXISTS (
            SELECT 1
            FROM transactions
            WHERE transactions.id = combined_transactions.transactable_id
              AND combined_transactions.transactable_type IN (
                'Transactions::Income',
                'Transactions::Expense',
                'Transactions::Draft'
              )
              AND (
                transactions.check_number ILIKE :query OR
                transactions.check_bank ILIKE :query OR
                transactions.reference_number ILIKE :query
              )
          ) OR EXISTS (
            SELECT 1
            FROM transfers
            WHERE transfers.id = combined_transactions.transactable_id
              AND combined_transactions.transactable_type = 'Transactions::Transfer'
              AND (
                transfers.check_number ILIKE :query OR
                transfers.check_bank ILIKE :query OR
                transfers.reference_number ILIKE :query
              )
          )
        SQL
      end

      def transactions_sql
        <<~SQL.squish
          transactions.check_number ILIKE :query OR
          transactions.check_bank ILIKE :query OR
          transactions.reference_number ILIKE :query
        SQL
      end

      def account_activities_sql
        <<~SQL.squish
          EXISTS (
            SELECT 1
            FROM transactions
            WHERE transactions.id = account_activities.activitable_id
              AND account_activities.activitable_type IN (
                'Transactions::Income',
                'Transactions::Expense'
              )
              AND (
                transactions.check_number ILIKE :query OR
                transactions.check_bank ILIKE :query OR
                transactions.reference_number ILIKE :query
              )
          ) OR EXISTS (
            SELECT 1
            FROM transfers
            WHERE transfers.id = account_activities.activitable_id
              AND account_activities.activitable_type = 'Transactions::Transfer'
              AND (
                transfers.check_number ILIKE :query OR
                transfers.check_bank ILIKE :query OR
                transfers.reference_number ILIKE :query
              )
          )
        SQL
      end
    end
  end
end
