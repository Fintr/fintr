# frozen_string_literal: true

module Transactions
  module Operations
    module Accounts
      class UpdateAccount < Dry::Operation
        class Contract < Dry::Validation::Contract
          params do
            required(:space_id).value(:string)
            required(:id).value(:string)
            required(:name).value(:string)
            optional(:balance_currency).value(:string)
            optional(:account_category).maybe(:string)
            optional(:account_number).maybe(:string)
            optional(:account_holder_name).maybe(:string)
            optional(:account_branch).maybe(:string)
          end

          rule(:account_category) do
            next if value.blank?

            unless Transactions::Account.account_categories.values.include?(value)
              key.failure("must be a valid account category")
            end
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
          account             = step find_account(params:)
          account             = step update_account(account:, params:)

          account
        end

        private

        def find_account(params:)
          account = Transactions::Account.find(params[:id])
          Success(account)
        rescue ActiveRecord::RecordNotFound
          Failure(account: "not found")
        end

        def update_account(account:, params:)
          attrs = { name: params[:name] }
          attrs[:balance_currency] = params[:balance_currency] if params[:balance_currency].present?
          attrs[:account_category] = params[:account_category] if params[:account_category].present?
          attrs[:account_number] = params[:account_number] if params.key?(:account_number)
          attrs[:account_holder_name] = params[:account_holder_name] if params.key?(:account_holder_name)
          attrs[:account_branch] = params[:account_branch] if params.key?(:account_branch)
          save_result = SaveAccount.new.call(
            account:,
            cause: "account_update",
            operation: self.class.name,
            action: "update",
            attributes: attrs
          )
          return save_result if save_result.failure?

          Success(account)
        rescue ActiveRecord::RecordInvalid => e
          Failure(**account.errors.to_hash, error: e, expected: true)
        end
      end
    end
  end
end
