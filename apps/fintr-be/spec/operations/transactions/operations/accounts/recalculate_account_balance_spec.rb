# frozen_string_literal: true

require "rails_helper"

RSpec.describe Transactions::Operations::Accounts::RecalculateAccountBalance do
  include Dry::Monads[:result]

  let(:operation) { described_class.new }
  let(:user) { create(:user) }
  let(:space) { create(:personal_space, currency: "PHP") }
  let(:usd_account) do
    create(
      :account,
      space:,
      name: "Gotrade",
      balance: Money.from_amount(2_174_678.35, "USD"),
      balance_currency: "USD",
      account_category: "investment"
    )
  end
  let(:php_account) do
    create(
      :account,
      space:,
      name: "EastWest",
      balance: Money.from_amount(-59_464.25, "PHP"),
      balance_currency: "PHP"
    )
  end
  let(:binance) do
    create(
      :account,
      space:,
      name: "Binance",
      balance: Money.from_amount(0, "USD"),
      balance_currency: "USD",
      account_category: "investment"
    )
  end
  let(:income_category) { create(:category, space:, category_type: "income", name: "Initial Balance") }
  let(:expense_category) { create(:category, :expense, space:, name: "Trading") }

  describe "#call" do
    context "when a USD account stored PHP transfer cents as USD" do
      let!(:income) do
        create(
          :income_transaction,
          user:,
          space:,
          account: usd_account,
          category: income_category,
          amount: Money.from_amount(921, "USD"),
          amount_currency: "USD",
          balance_currency: "USD",
          balance_state: "calculated",
          date: Date.new(2023, 6, 30)
        )
      end
      let!(:expense) do
        create(
          :expense_transaction,
          user:,
          space:,
          account: usd_account,
          category: expense_category,
          amount: Money.from_amount(900, "USD"),
          amount_currency: "USD",
          balance_currency: "USD",
          balance_state: "calculated",
          date: Date.new(2026, 12, 11)
        )
      end
      let!(:incoming_transfer) do
        create(
          :transfer,
          user:,
          space:,
          from_account: binance,
          to_account: usd_account,
          amount: Money.from_amount(542.83, "USD"),
          balance_state: "calculated",
          date: Date.new(2026, 5, 15)
        )
      end
      let!(:outgoing_transfer) do
        transfer = Transactions::Transfer.new(
          user:,
          space:,
          from_account: usd_account,
          to_account: php_account,
          amount: Money.from_amount(32_037.89, "PHP"),
          transaction_cost: Money.from_amount(0, "PHP"),
          balance_state: "calculated",
          schedule_type: "one_time",
          schedule: {},
          date: Date.new(2026, 12, 11)
        )
        transfer.build_currency_conversion(
          space_id: space.id,
          original_amount_cents: 50_000,
          original_currency: "USD",
          converted_amount_cents: 3_203_789,
          converted_currency: "PHP",
          exchange_rate: 64.07578,
          source: "auto",
          rate_timestamp: Time.current
        )
        transfer.save!
        transfer
      end

      it "succeeds" do
        result = operation.call(account_id: usd_account.id)

        expect(result).to be_success
      end

      it "restores the USD ledger balance" do
        operation.call(account_id: usd_account.id)

        expect(usd_account.reload.balance.amount.to_d).to eq(BigDecimal("63.83"))
      end

      it "keeps the account currency in USD" do
        operation.call(account_id: usd_account.id)

        expect(usd_account.reload.balance_currency).to eq("USD")
      end

      it "returns the stored and calculated amounts" do
        result = operation.call(account_id: usd_account.id)

        expect(result.value!).to include(
          account_id: usd_account.id,
          stored_balance: BigDecimal("2174678.35"),
          calculated_balance: BigDecimal("63.83"),
          currency: "USD",
          applied: true
        )
      end
    end

    context "when dry_run is true" do
      let!(:income) do
        create(
          :income_transaction,
          user:,
          space:,
          account: usd_account,
          category: income_category,
          amount: Money.from_amount(100, "USD"),
          amount_currency: "USD",
          balance_currency: "USD",
          balance_state: "calculated"
        )
      end

      it "does not change the stored balance" do
        operation.call(account_id: usd_account.id, dry_run: true)

        expect(usd_account.reload.balance.amount.to_d).to eq(BigDecimal("2174678.35"))
      end

      it "reports that the repair was not applied" do
        result = operation.call(account_id: usd_account.id, dry_run: true)

        expect(result.value![:applied]).to be(false)
      end
    end

    context "when a pending transaction exists" do
      let!(:calculated_income) do
        create(
          :income_transaction,
          user:,
          space:,
          account: usd_account,
          category: income_category,
          amount: Money.from_amount(50, "USD"),
          amount_currency: "USD",
          balance_currency: "USD",
          balance_state: "calculated"
        )
      end
      let!(:pending_income) do
        create(
          :income_transaction,
          user:,
          space:,
          account: usd_account,
          category: income_category,
          amount: Money.from_amount(25, "USD"),
          amount_currency: "USD",
          balance_currency: "USD",
          balance_state: "pending"
        )
      end

      it "ignores pending rows" do
        operation.call(account_id: usd_account.id)

        expect(usd_account.reload.balance.amount.to_d).to eq(BigDecimal("50"))
      end
    end

    context "when the account is missing" do
      it "returns a not found failure" do
        result = operation.call(account_id: "missing-account")

        expect(result).to be_failure
        expect(result.failure).to include(account_id: "not found")
      end
    end
  end
end
