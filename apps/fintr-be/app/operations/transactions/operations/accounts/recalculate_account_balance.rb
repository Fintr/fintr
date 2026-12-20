# frozen_string_literal: true

module Transactions
  module Operations
    module Accounts
      # Rebuilds +account.balance+ from calculated transactions and transfers.
      # Transfer legs use booked FX magnitudes so a USD account is not charged PHP cents.
      class RecalculateAccountBalance < Dry::Operation
        class Contract < Dry::Validation::Contract
          params do
            required(:account_id).value(:string)
            optional(:dry_run).maybe(:bool)
          end
        end

        def call(params)
          params = step validate(params:)
          account = step find_account(params:)
          calculated_balance = step calculate_balance(account:)
          step persist_balance(
            params:,
            account:,
            calculated_balance:
          )
        end

        private

        def validate(params:)
          result = Contract.new.call(**params)
          return Failure(result.errors.to_h) unless result.success?

          Success(result.to_h)
        end

        def find_account(params:)
          account = Transactions::Account.find_by(id: params[:account_id])
          return Failure(account_id: "not found") unless account

          Success(account)
        end

        def calculate_balance(account:)
          transaction_total = step sum_transaction_effects(account:)
          transfer_total = step sum_transfer_effects(account:)
          calculated_amount = (transaction_total + transfer_total).round(2)

          Success(
            Money.from_amount(
              calculated_amount,
              account.balance_currency
            )
          )
        end

        def sum_transaction_effects(account:)
          total = BigDecimal("0")

          calculated_transactions(account:).find_each do |transaction|
            effect_result = ResolveSignedBalanceEffect.new.call(
              transaction:,
              account:
            )
            return effect_result if effect_result.failure?

            total += BigDecimal(effect_result.value![:amount].to_s)
          end

          Success(total)
        end

        def sum_transfer_effects(account:)
          total = BigDecimal("0")

          calculated_transfers(account:).find_each do |transfer|
            effect_result = ResolveSignedTransferBalanceEffect.new.call(
              transfer:,
              account:
            )
            return effect_result if effect_result.failure?

            total += BigDecimal(effect_result.value![:amount].to_s)
          end

          Success(total)
        end

        def persist_balance(params:, account:, calculated_balance:)
          stored_balance = account.balance
          dry_run = params[:dry_run] == true
          payload = {
            account_id: account.id,
            account_name: account.name,
            stored_balance: stored_balance.amount.to_d,
            calculated_balance: calculated_balance.amount.to_d,
            currency: account.balance_currency,
            applied: false
          }

          return Success(payload) if dry_run
          return Success(payload.merge(applied: true)) if stored_balance.amount.to_d == calculated_balance.amount.to_d

          account.assign_attributes(balance: calculated_balance)
          save_result = SaveAccount.new.call(
            account:,
            cause: "account_recalculate_balance",
            operation: self.class.name
          )
          return save_result if save_result.failure?

          Success(payload.merge(applied: true))
        end

        def calculated_transactions(account:)
          account.transactions
            .calculated
            .non_draft
        end

        def calculated_transfers(account:)
          Transactions::Transfer
            .includes(:currency_conversion, :from_account, :to_account)
            .where(balance_state: "calculated")
            .where(
              "from_account_id = :account_id OR to_account_id = :account_id",
              account_id: account.id
            )
        end
      end
    end
  end
end
