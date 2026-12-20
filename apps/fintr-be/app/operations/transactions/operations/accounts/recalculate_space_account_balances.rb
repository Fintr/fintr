# frozen_string_literal: true

module Transactions
  module Operations
    module Accounts
      class RecalculateSpaceAccountBalances < Dry::Operation
        class Contract < Dry::Validation::Contract
          params do
            required(:space_id).value(:string)
            optional(:dry_run).maybe(:bool)
          end
        end

        def call(params)
          params = step validate(params:)
          space = step find_space(params:)
          step recalculate_accounts(
            params:,
            space:
          )
        end

        private

        def validate(params:)
          result = Contract.new.call(**params)
          return Failure(result.errors.to_h) unless result.success?

          Success(result.to_h)
        end

        def find_space(params:)
          space = Spaces::Space.find_by(id: params[:space_id])
          return Failure(space_id: "not found") unless space

          Success(space)
        end

        def recalculate_accounts(params:, space:)
          results = []

          space.accounts.kept.find_each do |account|
            result = RecalculateAccountBalance.new.call(
              account_id: account.id,
              dry_run: params[:dry_run]
            )
            return result if result.failure?

            results << result.value!
          end

          Success(
            space_id: space.id,
            accounts: results
          )
        end
      end
    end
  end
end
