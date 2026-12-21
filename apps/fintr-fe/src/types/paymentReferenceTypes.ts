export type PaymentReferenceFields = {
  checkNumber?: string | null;
  checkBank?: string | null;
  checkDate?: string | null;
  referenceNumber?: string | null;
};

export const emptyPaymentReferenceFields = (): Required<{
  [K in keyof PaymentReferenceFields]: string;
}> => ({
  checkNumber: "",
  checkBank: "",
  checkDate: "",
  referenceNumber: "",
});

export const paymentReferencePayload = (
  fields: PaymentReferenceFields,
): PaymentReferenceFields => ({
  checkNumber: fields.checkNumber?.trim() || undefined,
  checkBank: fields.checkBank?.trim() || undefined,
  checkDate: fields.checkDate?.trim() || undefined,
  referenceNumber: fields.referenceNumber?.trim() || undefined,
});

export const paymentReferenceFieldsFrom = (
  source?: PaymentReferenceFields | Record<string, unknown> | null,
): Required<{
  [K in keyof PaymentReferenceFields]: string;
}> => {
  const record = (source ?? {}) as Record<string, unknown>;
  return {
    checkNumber: String(record.checkNumber ?? record.check_number ?? ""),
    checkBank: String(record.checkBank ?? record.check_bank ?? ""),
    checkDate: String(record.checkDate ?? record.check_date ?? "").slice(0, 10),
    referenceNumber: String(
      record.referenceNumber ?? record.reference_number ?? "",
    ),
  };
};
