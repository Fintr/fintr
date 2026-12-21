import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CalculatorInput } from "@/components/ui/calculator-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CurrencyPicker } from "@/components/ui/currency-picker";
import { useNumberInput } from "@/hooks/useNumberInput";
import { getCurrencySymbol, numberFormatting } from "@/lib/utils";
import { Plus } from "lucide-react";
import { useAccounts } from "@/hooks/async/useAccounts";
import { useAuthApi } from "@/hooks/useAuthApi";
import { useSpaceContext } from "@/hooks/useSpaceContext";
import AccountBankDetailsFields from "@/components/dashboard/forms/AccountBankDetailsFields";

export interface NewAccountData {
  name: string;
  balance: number;
  accountCategory: string;
  balanceCurrency?: string;
  accountNumber?: string;
  accountHolderName?: string;
  accountBranch?: string;
}

interface AddAccountFormProps {
  onAddAccount?: (accountData: NewAccountData) => void;
  currencySymbol?: string;
  showHeading?: boolean;
  onSuccessClose?: () => void;
}

const AddAccountForm: React.FC<AddAccountFormProps> = ({
  onAddAccount,
  currencySymbol: _currencySymbol = "₱",
  showHeading = true,
  onSuccessClose,
}) => {
  const { api } = useAuthApi();
  const { currentSpace } = useSpaceContext(api);
  const spaceCurrency = currentSpace?.currency ?? "PHP";
  const [name, setName] = useState("");
  const [accountCategory, setAccountCategory] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountBranch, setAccountBranch] = useState("");
  const [balanceCurrency, setBalanceCurrency] = useState(spaceCurrency);
  const balanceInput = useNumberInput();
  const { createAccount, isCreating, accountCategoryOptions } = useAccounts();

  useEffect(() => {
    setBalanceCurrency(spaceCurrency);
  }, [spaceCurrency]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !accountCategory) return;

    const accountData = {
      name: name.trim(),
      balance: numberFormatting.cleanForBackend(balanceInput.displayValue),
      accountCategory: accountCategory,
      balanceCurrency: balanceCurrency,
      accountNumber: accountNumber.trim() || undefined,
      accountHolderName: accountHolderName.trim() || undefined,
      accountBranch: accountBranch.trim() || undefined,
    };

    try {
      await createAccount(accountData);

    // Reset form
    setName("");
    balanceInput.reset();
    setAccountCategory("");
    setAccountNumber("");
    setAccountHolderName("");
    setAccountBranch("");
    setBalanceCurrency(spaceCurrency);
      
      // Call the optional callback if provided
      if (onAddAccount) {
        onAddAccount(accountData);
      }
      onSuccessClose?.();
    } catch (error) {
      console.error('Failed to create account:', error);
      // Error handling is already done in the hook with toast
    }
  };

  return (
    <div>
      {showHeading ? (
        <h3 className="text-xl font-medium mb-4">Add New Account</h3>
      ) : null}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="account-name">Account Name</Label>
          <Input
            id="account-name"
            placeholder="e.g., BPI Savings"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={isCreating}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="account-category">Account Category</Label>
          <Select value={accountCategory} onValueChange={setAccountCategory} >
            <SelectTrigger id="account-category">
              <SelectValue placeholder="Select account category" />
            </SelectTrigger>
            <SelectContent>
              {accountCategoryOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <AccountBankDetailsFields
          idPrefix="add-account"
          values={{
            accountNumber,
            accountHolderName,
            accountBranch,
          }}
          onChange={(field, value) => {
            if (field === "accountNumber") setAccountNumber(value);
            if (field === "accountHolderName") setAccountHolderName(value);
            if (field === "accountBranch") setAccountBranch(value);
          }}
          disabled={isCreating}
        />

        <div className="space-y-2">
          <CurrencyPicker
            label="Currency"
            placeholder="Search by name or code (e.g. PHP, US Dollar)..."
            value={balanceCurrency}
            onChange={setBalanceCurrency}
            disabled={isCreating}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="current-balance">Current Balance</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm leading-none z-10">
              {getCurrencySymbol(balanceCurrency)}
              {"\u00A0"}
            </span>
            <CalculatorInput
              id="current-balance"
              className={
                getCurrencySymbol(balanceCurrency).length > 1
                  ? "pl-16"
                  : "pl-8"
              }
              placeholder="0.00"
              value={balanceInput.displayValue}
              onChange={(value) => balanceInput.handleInputChange(value)}
              disabled={isCreating}
            />
          </div>
        </div>

        <Button
          type="submit"
          className="w-full bg-primary hover:bg-primary/80"
          disabled={isCreating || !name.trim() || !accountCategory}
        >
          <Plus className="h-4 w-4 mr-2" /> 
          {isCreating ? "Adding Account..." : "Add Account"}
        </Button>
      </form>
    </div>
  );
};

export default AddAccountForm;
