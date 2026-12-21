# frozen_string_literal: true

module HasPaymentReferences
  extend ActiveSupport::Concern

  included do
    before_validation :normalize_payment_references
  end

  private

  def normalize_payment_references
    self.check_number = check_number.to_s.strip.presence
    self.check_bank = check_bank.to_s.strip.presence
    self.reference_number = reference_number.to_s.strip.presence
  end
end
