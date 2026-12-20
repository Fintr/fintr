# frozen_string_literal: true

module Transactions
  module Operations
    module Transfers
      class UpdateCalculateBalances < Dry::Operation
        # transfer has to be a transfer with changes
        class Contract < Dry::Validation::Contract
          params do
            required(:transfer).filled
          end

          rule(:transfer) do
            key.failure("must be a transfer") unless value.is_a?(Transactions::Transfer)
            key.failure("must be a transfer with changes") unless value.changed?
          end
        end

        def validate(params:)
          contract = Contract.new.call(**params)
          return Failure(contract.errors.to_h) unless contract.success?

          Success(contract.to_h)
        end

        include FailureHandler

        def call(params)
          params              = step validate(params:)
          transfer            = step dig_transfer(params:)
          previous_accounts   = step find_previous_accounts(transfer:)
          current_accounts    = step find_current_accounts(transfer:)
          _                   = step update_balances(
                                      from: :previous,
                                      transfer:,
                                      from_account: previous_accounts[:from_account],
                                      to_account: previous_accounts[:to_account]
                                    )
          _                   = step update_balances(
                                      from: :current,
                                      transfer:,
                                      from_account: current_accounts[:from_account],
                                      to_account: current_accounts[:to_account]
                                    )
          Success(transfer)
        end

        private

        def dig_transfer(params:)
          Success(params[:transfer])
        end

        def find_previous_accounts(transfer:)
          from_account = Transactions::Account.find(transfer.from_account_id_was)
          to_account = Transactions::Account.find(transfer.to_account_id_was)
          Success({
            from_account: from_account,
            to_account: to_account
          })
        rescue ActiveRecord::RecordNotFound => e
          Failure(account: "previous account not found", error: e, expected: true)
        end

        def find_current_accounts(transfer:)
          from_account = transfer.from_account
          to_account = transfer.to_account
          Success({
            from_account: from_account,
            to_account: to_account
          })
        rescue ActiveRecord::RecordNotFound => e
          Failure(account: "current account not found", error: e, expected: true)
        end

        def update_balances(from:, transfer:, from_account:, to_account:)
          from_account.reload
          to_account.reload
          snapshot = snapshot_transfer(
            transfer:,
            from:
          )
          debit = step booked_debit(
            transfer: snapshot,
            account: from_account
          )
          credit = step booked_credit(
            transfer: snapshot,
            account: to_account
          )

          case from
          when :previous
            from_account.balance = Money.from_amount(
              (BigDecimal(from_account.balance.amount.to_s) + debit).round(2),
              from_account.balance_currency
            )
            to_account.balance = Money.from_amount(
              (BigDecimal(to_account.balance.amount.to_s) - credit).round(2),
              to_account.balance_currency
            )
          when :current
            from_account.balance = Money.from_amount(
              (BigDecimal(from_account.balance.amount.to_s) - debit).round(2),
              from_account.balance_currency
            )
            to_account.balance = Money.from_amount(
              (BigDecimal(to_account.balance.amount.to_s) + credit).round(2),
              to_account.balance_currency
            )
          else
            return Failure(action: "not supported")
          end

          cause = balance_update_cause(from:)
          save_result = ::Transactions::Operations::Accounts::SaveAccount.new.call(
            account: from_account,
            cause:,
            whodunnit: transfer.user_id,
            operation: self.class.name
          )
          return map_save_failure(save_result) if save_result.failure?

          save_result = ::Transactions::Operations::Accounts::SaveAccount.new.call(
            account: to_account,
            cause:,
            whodunnit: transfer.user_id,
            operation: self.class.name
          )
          return map_save_failure(save_result) if save_result.failure?

          Success({ from_account: from_account, to_account: to_account })
        rescue StandardError => e
          Failure(accounts: "failed to save", error: e)
        end

        def snapshot_transfer(transfer:, from:)
          snapshot = transfer.dup
          snapshot.id = transfer.id

          if from == :previous
            snapshot.amount_cents = transfer.amount_cents_was || transfer.amount_cents
            snapshot.amount_currency = transfer.amount_currency_was.presence || transfer.amount_currency
            snapshot.from_account_id = transfer.from_account_id_was
            snapshot.to_account_id = transfer.to_account_id_was
            snapshot.association(:from_account).target = Transactions::Account.find(snapshot.from_account_id)
            snapshot.association(:to_account).target = Transactions::Account.find(snapshot.to_account_id)
            snapshot.association(:currency_conversion).target = persisted_conversion(transfer:)
          else
            snapshot.association(:from_account).target = transfer.from_account
            snapshot.association(:to_account).target = transfer.to_account
            snapshot.association(:currency_conversion).target = transfer.currency_conversion
          end

          snapshot
        end

        def persisted_conversion(transfer:)
          ExchangeRates::CurrencyConversion.find_by(
            convertible_type: "Transactions::Transfer",
            convertible_id: transfer.id
          )
        end

        def booked_debit(transfer:, account:)
          rate_date = transfer.date.respond_to?(:to_date) ? transfer.date.to_date : transfer.date
          BookedTransferLegMagnitude.debit_magnitude(
            transfer:,
            account:,
            rate_date:
          )
        end

        def booked_credit(transfer:, account:)
          rate_date = transfer.date.respond_to?(:to_date) ? transfer.date.to_date : transfer.date
          BookedTransferLegMagnitude.credit_magnitude(
            transfer:,
            account:,
            rate_date:
          )
        end

        def balance_update_cause(from:)
          from == :previous ? "transfer_update_balance_revert" : "transfer_update_balance_apply"
        end

        def map_save_failure(save_result)
          Failure(
            accounts: "failed to save",
            error: save_result.failure[:error]
          )
        end
      end
    end
  end
end
