# frozen_string_literal: true

require "dry/operation/extensions/active_record"
module Transactions
  module Operations
    module Loans
      class CreateLoan < Dry::Operation
        class Contract < Dry::Validation::Contract
          params do
            # Current user and space
            required(:user_id).value(:string)
            required(:space_id).value(:string)

            # Loan details
            required(:principal_amount).value(:decimal, gt?: 0)
            required(:interest_rate).value(:decimal, gteq?: 0)
            required(:date).value(:date)
            required(:loan_type).value(:string)
            required(:entity_name).value(:string)
            required(:account_name).value(:string)
            required(:loan_term_months).value(:integer, gt?: 0)
            optional(:id).maybe(:string)
            optional(:description).value(:string)
            optional(:loan_category).maybe(:string)
            optional(:adjusts_account_balance).maybe(:bool)
            optional(:file)
            optional(:file_id).maybe(:string)
            # Client-generated UUID for idempotent offline / retry creates.
            optional(:client_mutation_id).value(:string)
          end

          rule(:loan_type) do
            valid_types = %w[borrowed lent]
            key.failure("must be one of: #{valid_types.join(", ")}") unless valid_types.include?(value)
          end

          rule(:loan_category) do
            next if value.blank?

            unless Transactions::Loan::LOAN_CATEGORIES.include?(value)
              key.failure("must be one of: #{Transactions::Loan::LOAN_CATEGORIES.join(", ")}")
            end
          end

          rule(:interest_rate) do
            key.failure("must be between 0 and 100") if value < 0 || value >= 100
          end
        end

        def validate(params:)
          contract = Contract.new.call(**params)
          return Failure(contract.errors.to_h) unless contract.success?

          Success(contract.to_h)
        end

        include FailureHandler
        include Dry::Operation::Extensions::ActiveRecord

        def call(params)
          params = step validate(params:)
          loan = step perform_create(params:)
          _ = step attach_file(loan:, params:)
          _ = step generate_embedding_async(loan:)
          loan = loan.reload
          step broadcast_created(loan:, params:)
          step try_unlock_achievements(loan:, params:)
        end

        private

        def try_unlock_achievements(loan:, params:)
          Achievements::EventHook.evaluate(
            user_id: params[:user_id],
            space_id: loan.space_id,
            event: "loan_created",
          )
          Success(loan)
        end

        def perform_create(params:)
          existing = find_idempotent_loan(params:)
          return Success(existing) if existing

          client_mutation_id = params[:client_mutation_id]

          begin
            loan = transaction do
              entity = step find_or_create_entity(params:)
              account = step find_account(params:)
              params = step transform_params(params:, entity:, account:)
              loan = step create_loan(params:)
              _ = step persist_client_mutation(
                params: params.merge(client_mutation_id:),
                loan:,
              )
              _ = step update_account_balance(loan:, account:)
              loan.reload
            end
            Success(loan)
          rescue ActiveRecord::RecordNotUnique
            replayed = find_idempotent_loan(
              params: params.merge(client_mutation_id:),
            )
            return Success(replayed) if replayed

            raise
          end
        end

        def find_idempotent_loan(params:)
          client_mutation_id = params[:client_mutation_id].to_s
          return nil if client_mutation_id.blank?

          mutation = Sync::ClientMutation.find_by(
            space_id: params[:space_id],
            client_mutation_id:,
          )
          return nil unless mutation

          Transactions::Loan.find_by(id: mutation.resource_id)
        end

        def persist_client_mutation(params:, loan:)
          client_mutation_id = params[:client_mutation_id].to_s
          return Success(loan) if client_mutation_id.blank?

          Sync::ClientMutation.create!(
            space_id: params[:space_id],
            client_mutation_id:,
            resource_type: loan.class.name,
            resource_id: loan.id,
            response_snapshot: { "id" => loan.id },
          )
          Success(loan)
        end

        def broadcast_created(loan:, params:)
          actor = Auth::User.find_by(id: params[:user_id]) || loan.user
          origin_client_mutation_id = params[:client_mutation_id].presence
          Transactions::Broadcasts::TransactionChange.created(
            transaction: loan,
            actor:,
            origin_client_mutation_id:,
          )
          ::Loans::Broadcasts::LoanChange.loan_created(
            loan:,
            actor:,
            origin_client_mutation_id:,
          )
          Success(loan)
        end

        def find_or_create_entity(params:)
          entity = Entities::Entity.find_or_create_by!(
            space_id: params[:space_id],
            entity_type: "loan",
            full_name: params[:entity_name]
          )
          Success(entity)
        rescue ActiveRecord::RecordInvalid => e
          Failure(entity_name: "could not be created", error: e, expected: true)
        rescue StandardError => e
          Failure(entity_name: "could not be created", error: e, expected: true)
        end

        def find_account(params:)
          account = Transactions::Account.kept.find_by(
            name: params[:account_name],
            space_id: params[:space_id]
          )
          return Failure(account_name: "not found") unless account

          Success(account)
        end

        def transform_params(params:, entity:, account:)
          params = params.dup
          params[:entity_id] = entity.id
          params[:account_id] = account.id
          params[:principal_amount_cents] = (params[:principal_amount] * 100).to_i
          params[:outstanding_balance_cents] = params[:principal_amount_cents]
          params[:currency] = account.space.currency.presence || "PHP"
          params[:maturity_date] = params[:date] + params[:loan_term_months].months
          params[:status] = "active"
          params[:adjusts_account_balance] = adjusts_account_balance?(params)
          params.delete(:principal_amount)
          params.delete(:entity_name)
          params.delete(:account_name)
          params.delete(:file)
          params.delete(:file_id)
          params.delete(:client_mutation_id)

          Success(params)
        end

        def adjusts_account_balance?(params)
          return true unless params.key?(:adjusts_account_balance)

          ActiveModel::Type::Boolean.new.cast(params[:adjusts_account_balance]) != false
        end

        def create_loan(params:)
          loan = Transactions::Loan.new(params)
          loan.save!
          Success(loan)
        rescue ActiveRecord::RecordInvalid => e
          Failure(errors: loan.errors.to_hash, error: e, expected: true)
        rescue StandardError => e
          Failure(error: e, expected: true)
        end

        def update_account_balance(loan:, account:)
          return Success(account.reload) unless loan.adjusts_account_balance

          # Reload account to get latest balance
          account.reload

          # Calculate balance change based on loan type
          # borrowed = money coming in (increase balance)
          # lent = money going out (decrease balance)
          balance_change = case loan.loan_type
          when "borrowed"
                            loan.principal_amount  # Add principal to account
          when "lent"
                            -loan.principal_amount  # Subtract principal from account
          else
                            Money.from_amount(0, loan.currency.presence || loan.space.currency.presence || "PHP")
          end

          old_balance = account.balance.amount
          new_balance = old_balance + balance_change.amount

          # Update account balance
          account.assign_attributes(balance: Money.from_amount(new_balance, account.balance_currency))
          save_result = ::Transactions::Operations::Accounts::SaveAccount.new.call(
            account:,
            cause: "loan_create_apply_balance",
            whodunnit: loan.user_id,
            operation: self.class.name
          )
          return save_result if save_result.failure?

          Success(account)
        rescue ActiveRecord::ActiveRecordError => e
          Failure(errors: account.errors.to_hash, error: e)
        end

        def attach_file(loan:, params:)
          return Success(loan) if params[:file].blank?

          Utils::ActiveStorage.attach_file(loan.files, params[:file], params[:space_id])
          Success(loan)
        end

        def generate_embedding_async(loan:)
          Ai::Embeddings::GenerateEmbeddingJob.perform_later(
            embeddable_id: loan.id,
            embeddable_type: loan.class.name,
            space_id: loan.space_id
          )
          Success(loan)
        end
      end
    end
  end
end
