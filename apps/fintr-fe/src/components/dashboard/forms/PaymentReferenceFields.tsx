"use client";

import React from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { CalendarPopover } from "@/components/ui/calendar-popover";
import { Button } from "@/components/ui/button";
import { CalendarIcon } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { PaymentReferenceFields as PaymentReferenceFieldValues } from "@/types/paymentReferenceTypes";

type PaymentReferenceFieldsProps = {
  values: PaymentReferenceFieldValues;
  onChange: (field: keyof PaymentReferenceFieldValues, value: string) => void;
  disabled?: boolean;
  idPrefix?: string;
};

const PaymentReferenceFields: React.FC<PaymentReferenceFieldsProps> = ({
  values,
  onChange,
  disabled = false,
  idPrefix = "payment",
}) => {
  const [checkDateOpen, setCheckDateOpen] = React.useState(false);
  const checkDateValue = values.checkDate?.trim() || "";

  return (
    <div className="space-y-3 rounded-md border border-border/70 p-3">
      <p className="text-sm font-medium text-primary">
        Check and reference details
      </p>
      <p className="text-xs text-muted-foreground">
        Optional. Use these for issued checks and online banking transfers.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-check-number`} className="text-sm">
            Check Number
          </Label>
          <Input
            id={`${idPrefix}-check-number`}
            value={values.checkNumber ?? ""}
            onChange={(event) => onChange("checkNumber", event.target.value)}
            placeholder="e.g. 001245"
            disabled={disabled}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-check-bank`} className="text-sm">
            Bank
          </Label>
          <Input
            id={`${idPrefix}-check-bank`}
            value={values.checkBank ?? ""}
            onChange={(event) => onChange("checkBank", event.target.value)}
            placeholder="e.g. PNB"
            disabled={disabled}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-check-date`} className="text-sm">
            Check Date
          </Label>
          <CalendarPopover
            open={checkDateOpen}
            onOpenChange={setCheckDateOpen}
            align="start"
            trigger={
              <Button
                id={`${idPrefix}-check-date`}
                type="button"
                variant="outline"
                disabled={disabled}
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !checkDateValue && "text-muted-foreground",
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {checkDateValue ? (
                  format(new Date(`${checkDateValue}T00:00:00`), "MMM d, yyyy")
                ) : (
                  <span>Pick a date</span>
                )}
              </Button>
            }
          >
            <Calendar
              mode="single"
              selected={
                checkDateValue
                  ? new Date(`${checkDateValue}T00:00:00`)
                  : undefined
              }
              onSelect={(date) => {
                onChange(
                  "checkDate",
                  date ? format(date, "yyyy-MM-dd") : "",
                );
                setCheckDateOpen(false);
              }}
              autoFocus
            />
          </CalendarPopover>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-reference-number`} className="text-sm">
            Reference Number
          </Label>
          <Input
            id={`${idPrefix}-reference-number`}
            value={values.referenceNumber ?? ""}
            onChange={(event) =>
              onChange("referenceNumber", event.target.value)
            }
            placeholder="Online banking reference"
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
};

export default PaymentReferenceFields;
