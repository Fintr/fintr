# frozen_string_literal: true

class AddCheckingToAccountCategory < ActiveRecord::Migration[8.1]
  def up
    execute <<~SQL.squish
      ALTER TYPE account_category ADD VALUE IF NOT EXISTS 'checking'
    SQL
  end

  def down
    raise ActiveRecord::IrreversibleMigration,
          "PostgreSQL enum values cannot be removed safely"
  end
end
