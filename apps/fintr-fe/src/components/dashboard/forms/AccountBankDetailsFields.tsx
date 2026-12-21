"use client";

import React from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export type AccountBankDetails = {
  accountNumber: string;
  accountHolderName: string;
  accountBranch: string;
};

type AccountBankDetailsFieldsProps = {
  values: AccountBankDetails;
  onChange: (field: keyof AccountBankDetails, value: string) => void;
  disabled?: boolean;
  idPrefix?: string;
};

const AccountBankDetailsFields: React.FC<AccountBankDetailsFieldsProps> = ({
  values,
  onChange,
  disabled = false,
  idPrefix = "account",
}) => {
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-number`}>Account Number</Label>
        <Input
          id={`${idPrefix}-number`}
          value={values.accountNumber}
          onChange={(event) => onChange("accountNumber", event.target.value)}
          placeholder="e.g. 1234-5678-9012"
          disabled={disabled}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-holder-name`}>Account holder name</Label>
        <Input
          id={`${idPrefix}-holder-name`}
          value={values.accountHolderName}
          onChange={(event) =>
            onChange("accountHolderName", event.target.value)
          }
          placeholder="Name on the bank account"
          disabled={disabled}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-branch`}>Account Branch</Label>
        <Input
          id={`${idPrefix}-branch`}
          value={values.accountBranch}
          onChange={(event) => onChange("accountBranch", event.target.value)}
          placeholder="e.g. Makati"
          disabled={disabled}
        />
      </div>
    </div>
  );
};

export default AccountBankDetailsFields;
