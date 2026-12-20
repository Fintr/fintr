# frozen_string_literal: true

require "rails_helper"

RSpec.describe Transactions::Operations::Accounts::RecalculateSpaceAccountBalances do
  let(:operation) { described_class.new }
  let(:user) { create(:user) }
  let(:space) { create(:personal_space, currency: "PHP") }
  let(:account) do
    create(
      :account,
      space:,
      name: "Gotrade",
      balance: Money.from_amount(2_174_678.35, "USD"),
      balance_currency: "USD"
    )
  end
  let(:income_category) { create(:category, space:, category_type: "income", name: "Salary") }

  describe "#call" do
    let!(:income) do
      create(
        :income_transaction,
        user:,
        space:,
        account:,
        category: income_category,
        amount: Money.from_amount(63.83, "USD"),
        amount_currency: "USD",
        balance_currency: "USD",
        balance_state: "calculated"
      )
    end

    it "rebuilds kept accounts in the space" do
      result = operation.call(space_id: space.id)

      expect(result).to be_success
    end

    it "sets the rebuilt USD balance" do
      operation.call(space_id: space.id)

      expect(account.reload.balance.amount.to_d).to eq(BigDecimal("63.83"))
    end

    it "returns one result per kept account" do
      result = operation.call(space_id: space.id)

      expect(result.value![:accounts].size).to eq(1)
    end

    context "when the space is missing" do
      it "returns a not found failure" do
        result = operation.call(space_id: "missing-space")

        expect(result).to be_failure
        expect(result.failure).to include(space_id: "not found")
      end
    end
  end
end
