# frozen_string_literal: true

namespace :accounts do
  desc "Rebuild one account balance from calculated transactions and transfers. DRY_RUN=1 to preview."
  task :recalculate, [:account_id] => :environment do |_t, args|
    unless args[:account_id].present?
      puts "Usage: rake accounts:recalculate[ACCOUNT_ID]"
      puts "Preview: DRY_RUN=1 rake accounts:recalculate[ACCOUNT_ID]"
      exit 1
    end

    dry_run = ENV["DRY_RUN"].to_s == "1"
    result = Transactions::Operations::Accounts::RecalculateAccountBalance.new.call(
      account_id: args[:account_id],
      dry_run:
    )

    if result.failure?
      puts "Failed: #{result.failure.inspect}"
      exit 1
    end

    print_account_repair(result.value!, dry_run:)
  end

  desc "Rebuild every kept account balance in a space. DRY_RUN=1 to preview."
  task :recalculate_space, [:space_id] => :environment do |_t, args|
    unless args[:space_id].present?
      puts "Usage: rake accounts:recalculate_space[SPACE_ID]"
      puts "Preview: DRY_RUN=1 rake accounts:recalculate_space[SPACE_ID]"
      exit 1
    end

    dry_run = ENV["DRY_RUN"].to_s == "1"
    result = Transactions::Operations::Accounts::RecalculateSpaceAccountBalances.new.call(
      space_id: args[:space_id],
      dry_run:
    )

    if result.failure?
      puts "Failed: #{result.failure.inspect}"
      exit 1
    end

    result.value![:accounts].each do |account_result|
      print_account_repair(account_result, dry_run:)
    end
  end
end

def print_account_repair(payload, dry_run:)
  action =
    if dry_run
      "preview"
    elsif payload[:applied]
      "updated"
    else
      "unchanged"
    end

  puts [
    action,
    payload[:account_name],
    payload[:account_id],
    "stored=#{payload[:stored_balance]} #{payload[:currency]}",
    "calculated=#{payload[:calculated_balance]} #{payload[:currency]}"
  ].join(" ")
end
