# frozen_string_literal: true

require "cgi"

module Attachments
  module Operations
    class Download < Dry::Operation
      ALLOWED_STORAGE_PREFIXES = [
        "https://storage.googleapis.com/fintr-production/",
        "https://storage.googleapis.com/fintr-staging/",
        "https://storage.googleapis.com/fintr-development/",
        "https://storage.googleapis.com/fintr-dev/"
      ].freeze

      class Contract < Dry::Validation::Contract
        params do
          required(:url).filled(:string)
          required(:space_id).filled(:string)
          optional(:user_id).maybe(:string)
        end
      end

      def call(params)
        params = step validate(params:)
        key = step authorized_key(params:)
        step read_file(key:)
      end

      private

      def validate(params:)
        result = Contract.new.call(**params)
        return Failure(result.errors.to_h) unless result.success?

        Success(result.to_h)
      end

      def authorized_key(params:)
        return Failure(url: "not allowed") unless allowed_url?(params[:url])

        key = object_key_from_url(params[:url])
        return Failure(url: "invalid") if key.blank?
        return Success(key) if key.start_with?("spaces/#{params[:space_id]}/")
        return Success(key) if ticket_attachment_allowed?(
          key:,
          user_id: params[:user_id]
        )

        Failure(space_id: "forbidden")
      end

      def read_file(key:)
        blob = ActiveStorage::Blob.find_by(key:)
        data = blob.present? ? blob.download : ActiveStorage::Blob.service.download(key)

        Success(
          data:,
          filename: blob&.filename&.to_s.presence || filename_from_key(key) || "attachment",
          content_type: blob&.content_type.presence || "application/octet-stream"
        )
      rescue ActiveStorage::FileNotFoundError
        Failure(file: "not found")
      end

      def allowed_url?(url)
        return false if url.include?("\n") || url.include?("\r")

        ALLOWED_STORAGE_PREFIXES.any? { |prefix| url.start_with?(prefix) }
      end

      def object_key_from_url(url)
        prefix = ALLOWED_STORAGE_PREFIXES.find { |candidate| url.start_with?(candidate) }
        return nil unless prefix

        raw_key = url.delete_prefix(prefix).split(/[?#]/, 2).first.to_s
        return nil if raw_key.blank?

        decode_object_key(raw_key).presence
      end

      def decode_object_key(raw_key)
        CGI.unescapeURIComponent(raw_key)
      rescue ArgumentError
        raw_key
      end

      def ticket_attachment_allowed?(key:, user_id:)
        return false if user_id.blank?

        user = Auth::User.find_by(id: user_id)
        return false unless user

        blob = ActiveStorage::Blob.find_by(key:)
        return false unless blob

        blob.attachments.any? do |attachment|
          ticket = ticket_for_attachment(attachment.record)
          next false unless ticket

          user.has_role?(:admin) || ticket.user_id == user.id
        end
      end

      def ticket_for_attachment(record)
        case record
        when Crm::Ticket
          record
        when Crm::TicketResponse
          record.ticket
        end
      end

      def filename_from_key(key)
        base = File.basename(key.to_s)
        base.presence
      end
    end
  end
end
