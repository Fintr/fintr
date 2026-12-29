# frozen_string_literal: true

module Api
  module V1
    module Spaces
      class UsersController < ApiController
        # GET /api/v1/spaces/:space_code/users
        def index
          ensure_space_admin!
          return if performed?

          # Reload space to ensure fresh owner_id after potential transfers
          space = current_space.reload
          users = space.users.includes(:roles)
          render_success(
            data: {
              users: ::Spaces::Serializers::SpaceUserSerializer.render_as_hash(users, space: space)
            }
          )
        end

        # POST /api/v1/spaces/:space_code/users/grant_access
        def grant_access
          ensure_space_admin!
          return if performed?

          operation = ::Spaces::Operations::GrantAccess.new.call(
            with_current_params(grant_access_params)
          )
          unless operation.success?
            return render_unprocessable_content(
              message: grant_access_failure_message(operation.failure),
              details: operation.failure,
            )
          end

          render_success(data: operation.value!)
        end

        # DELETE /api/v1/spaces/:space_code/users/:user_id
        def remove
          ensure_space_admin!
          return if performed?

          operation = ::Spaces::Operations::RemoveUser.new.call(
            with_current_params(remove_params).merge(target_user_id: params[:id])
          )
          return render_unprocessable_content(details: operation.failure) unless operation.success?

          render_success(message: "User removed from space")
        end

        private

        def grant_access_params
          params.permit(:email, :role)
        end

        def grant_access_failure_message(failure)
          return failure if failure.is_a?(String)
          return "Unprocessable Entity" unless failure.is_a?(Hash)

          nested_errors = failure[:errors] || failure["errors"]
          source = nested_errors.presence || failure
          first_message =
            case source
            when Hash
              source.values.flatten.find { |value| value.is_a?(String) }
            when Array
              source.find { |value| value.is_a?(String) }
            end

          first_message.presence || "Unprocessable Entity"
        end

        def remove_params
          params.permit(:id)
        end
      end
    end
  end
end
