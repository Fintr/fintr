# frozen_string_literal: true

module Transactions
  class Account < ApplicationRecord
    DEFAULT_ACCOUNT_MAPPING = {
      cash: "Cash",
      checking: "Checking",
      savings: "Savings",
      debit: "Debit Card",
      credit_card: "Credit Card",
      e_wallet: "E-Wallet"
    }.freeze
    ACCOUNT_CATEGORY_LABELS = {
      cash: "Cash",
      checking: "Checking",
      savings: "Savings",
      debit: "Debit Card",
      credit_card: "Credit Card",
      e_wallet: "E-Wallet",
      loan: "Loan",
      investment: "Investment"
    }.freeze

    # Liquid cash categories included in the "Cash only" accounts total.
    CASH_TOTAL_CATEGORIES = %w[
      cash
      checking
      savings
      debit
      e_wallet
    ].freeze

    # Liability categories included in the "Payable (Credit card)" accounts total.
    PAYABLE_TOTAL_CATEGORIES = %w[
      credit_card
    ].freeze

    include Discard::Model
    include Versionable

    belongs_to :space, class_name: "Spaces::Space"
    has_many :transactions, dependent: nil

    monetize :balance_cents, allow_nil: false

    validates :name, presence: true
    validates :name, uniqueness: {
      scope: :space_id,
      conditions: -> { where(discarded_at: nil) }
    }
    validates :balance_cents, presence: true
    validates :balance_currency, presence: true
    validates :account_number, length: { maximum: 64 }, allow_blank: true
    validates :account_holder_name, length: { maximum: 120 }, allow_blank: true
    validates :account_branch, length: { maximum: 120 }, allow_blank: true

    before_validation :normalize_bank_details

    enum :account_category, {
      cash: "cash",
      checking: "checking",
      savings: "savings",
      debit: "debit",
      credit_card: "credit_card",
      e_wallet: "e_wallet",
      loan: "loan",
      investment: "investment"
    } # Change ACCOUNT_CATEGORY_LABELS to match the enum values

    def self.account_category_options
      ACCOUNT_CATEGORY_LABELS.map do |key, value|
        {
          value: key,
          label: value
        }
      end
    end

    def self.cash_total_category?(category)
      CASH_TOTAL_CATEGORIES.include?(category.to_s)
    end

    def self.payable_total_category?(category)
      PAYABLE_TOTAL_CATEGORIES.include?(category.to_s)
    end

    private

    def normalize_bank_details
      self.account_number = account_number.to_s.strip.presence
      self.account_holder_name = account_holder_name.to_s.strip.presence
      self.account_branch = account_branch.to_s.strip.presence
    end
  end
end
