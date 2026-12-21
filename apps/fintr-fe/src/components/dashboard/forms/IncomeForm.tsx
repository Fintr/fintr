import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { Label } from "../../ui/label";
import { Input } from "../../ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select";
import { Button } from "../../ui/button";
import { Upload, CalendarIcon } from "lucide-react";
import { Calendar } from "../../ui/calendar";
import { CalendarPopover } from "@/components/ui/calendar-popover";
import { PhilippinesTaxCalculator } from "../../ui/philippines-tax-calculator";
import { format, endOfMonth } from "date-fns";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { accountOptionsAtom } from "@/atoms/dashboardAtoms";
import { useTransactionCategories } from "@/hooks/async/useTransactionCategories";
import * as z from "zod"; 
import { toast } from "sonner";
import { useAuthApi } from "@/hooks/useAuthApi";
import {
  editLockedAccountLedgerCurrency,
  isAccountSelectOptionDisabledForEdit,
} from "@/utils/accountSelectEditLocks";
import { extractFieldErrors } from "@/utils/errorUtils";
import { FormError } from "@/components/ui/form-error";
import { numberFormatting, cn } from "@/lib/utils";
import { celebrateIncomeCreated } from "@/lib/celebrate-income";
import { useNumberInput } from "@/hooks/useNumberInput";
import { useQueryClient } from "@tanstack/react-query";
import { createTransactionLocalFirst } from "@/services/transactions/create-local-first";
import { updateTransaction } from "@/services/transactions/mutation";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { ScheduleTypeEnum, TransactionTypeEnum, BASIC_SCHEDULE_TYPE_OPTIONS } from "@/constants/transactionConstants";
import GridPicker from "./GridPicker";
import { TagMultiPicker } from "./TagMultiPicker";
import { useTransactionTags } from "@/hooks/async/useTransactionTags";
import { useInitializeDefaultTransactionTags } from "@/hooks/useInitializeDefaultTransactionTags";
import TransactionScheduleFields from "./TransactionScheduleFields";
import { CategoryTypeEnum } from "@/types/categoryTypes";
import {
  buildTransactionCategoryFields,
  categoryPickerValueFromReceiptOrTransaction,
  parseCategoryPickerValue,
} from "@/types/categoryTreeTypes";
import { UpdateTransactionType } from "@/types/transactionTypes";
import FileUploadField from "./FileUploadField";
import TransactionEntityField from "./TransactionEntityField";
import TransactionDescriptionField from "./TransactionDescriptionField";
import PaymentReferenceFields from "./PaymentReferenceFields";
import {
  emptyPaymentReferenceFields,
  paymentReferenceFieldsFrom,
  paymentReferencePayload,
} from "@/types/paymentReferenceTypes";
import { DeleteButton } from "../tabs/transactions/buttons/DeleteButton";
import { StickyFormActions, pinnedFormScrollAreaClassName } from "./StickyFormActions";
import {
  AmountWithRatePicker,
  type ConversionSnapshot,
} from "./AmountWithRatePicker";
import { resolvePrefillAmountCurrency, buildTransactionFileUpdateFields } from "@/utils/formUtils";
import {
  ensureLockedCategoryInTreeOptions,
  isLockedIncomeCategoryName,
  lockedCategoryRefForIncomeEdit,
} from "@/utils/lockedSystemCategories";
import {
  conversionSnapshotMatchesAmountCurrency,
  conversionSnapshotMatchesTarget,
  createTransactionNeedsConversion,
  resolveAmountPickerTargetCurrency,
  shouldShowAmountFxInEdit,
  shouldUseStoredConversionForPreview,
  transactionHadStoredConversion,
  transactionNeedsConversion,
  withEditOriginalCurrency,
} from "@/utils/amountPickerTargetCurrency";
import { signedTransactionFormAmountString } from "@/utils/transactionFormAmount";
import {
  amountDirtySignature,
  conversionDirtySignature,
  dateDirtySignature,
  fileDirtySignature,
  isEditSnapshotDirty,
  tagIdsDirtySignature,
  useAttachmentDirtyBaseline,
} from "@/utils/transactionEditDirty";

// Income form schema using Zod
const incomeFormSchema = z.object({
  amount: z.string().min(1, "Amount is required").refine(val => !isNaN(parseFloat(val)) && parseFloat(val) !== 0, { message: "Amount cannot be zero" }),
  description: z.string().optional(),
  checkNumber: z.string().optional(),
  checkBank: z.string().optional(),
  checkDate: z.string().optional(),
  referenceNumber: z.string().optional(),
  categoryName: z.string().min(1, "Category is required"),
  accountName: z.string().min(1, "Account is required"),
  scheduleType: z.enum([
    ScheduleTypeEnum.ONE_TIME, 
    ScheduleTypeEnum.REPEAT
  ]),
  repeatInterval: z.string().optional(),
  file: z.any().optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.scheduleType === ScheduleTypeEnum.REPEAT) {
    if (!data.repeatInterval) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Repeat interval is required for recurring income",
        path: ["repeatInterval"]
      });
    }
  }
});

// Type for form values (derived from Zod schema)
type IncomeFormValues = z.infer<typeof incomeFormSchema>;

// Props for IncomeForm
interface IncomeFormProps {
  id?: string;
  date: Date | undefined;
  setDate: React.Dispatch<React.SetStateAction<Date | undefined>>;
  /** Space default currency; used as fallback and to detect when account currency differs */
  spaceCurrency?: string;
  /** When set, this currency is pre-selected when the form opens (e.g. from space settings). */
  defaultTransactionCurrency?: string | null;
  onAddCustomCategory?: (categoryName: string) => void;
  onAddCustomAccount?: (accountName: string) => void;
  onSubmitSuccess?: (data: any) => void | Promise<void>;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  formRef?: React.RefObject<HTMLFormElement>;
  // Edit mode props
  initialData?: UpdateTransactionType & { draftId?: string };
  isEditMode?: boolean;
  onFileUpdate?: (file: File | null) => void; // New prop for file updates
  onDelete?: () => void; // New prop for delete action
  /** When set, all fields are read-only (another user is editing via presence). */
  editingLockedReason?: string | null;
  /** Amount carried across Add Transaction tabs (expense/income/transfer/loan). */
  prefillAmount?: string;
  onPrefillAmountChange?: (amount: string) => void;
}

// Main Income Form
const IncomeForm: React.FC<IncomeFormProps> = ({
  date,
  setDate,
  spaceCurrency,
  defaultTransactionCurrency,
  onAddCustomCategory,
  onAddCustomAccount,
  onSubmitSuccess,
  onCancel,
  onDirtyChange,
  formRef,
  id,
  initialData,
  isEditMode = false,
  onFileUpdate,
  onDelete,
  editingLockedReason = null,
  prefillAmount,
  onPrefillAmountChange,
}) => {
  const { incomeCategoryOptions: categoryOptionsRaw } = useTransactionCategories();
  const { tags: availableTags, createTag } = useTransactionTags();
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    () => initialData?.tags?.map((tag) => tag.id) ?? initialData?.tagIds ?? [],
  );

  useInitializeDefaultTransactionTags({
    tags: availableTags,
    isEditMode,
    hasInitialTags: Boolean(
      initialData?.tags?.length || initialData?.tagIds?.length,
    ),
    setSelectedTagIds,
  });
  const accountOptions = useAtomValue(accountOptionsAtom);
  const queryClient = useQueryClient();
  const [spaceCode] = useLocalStorage("spaceCode", "");

  const lockedCategoryForEdit = useMemo(
    () =>
      lockedCategoryRefForIncomeEdit(
        isEditMode,
        initialData?.categoryName,
        initialData?.categoryId,
      ),
    [isEditMode, initialData?.categoryId, initialData?.categoryName],
  );

  const categoryOptions = useMemo(
    () =>
      ensureLockedCategoryInTreeOptions(
        categoryOptionsRaw,
        lockedCategoryForEdit,
      ),
    [categoryOptionsRaw, lockedCategoryForEdit],
  );

  const isCategoryLockedForEdit =
    isEditMode && isLockedIncomeCategoryName(initialData?.categoryName);
  const { api } = useAuthApi();

  // Use provided spaceCurrency or fallback to PHP if not provided
  const effectiveSpaceCurrency = spaceCurrency ?? "PHP";

  const amountCurrencyOptions = useMemo(() => {
    const fromAccounts = Array.from(
      new Set(
        accountOptions
          .map((a) => a.currency)
          .filter((c): c is string => Boolean(c))
      )
    );
    let codes = fromAccounts.length > 0 ? fromAccounts : ["PHP"];
    if (
      defaultTransactionCurrency &&
      defaultTransactionCurrency.length === 3 &&
      !codes.includes(defaultTransactionCurrency)
    ) {
      codes = [defaultTransactionCurrency, ...codes];
    }

    if (!isEditMode || !initialData) {
      return codes;
    }

    const data = initialData as Record<string, unknown>;
    const conversion = (
      data.currencyConversion ?? data.currency_conversion
    ) as Record<string, unknown> | undefined;

    return withEditOriginalCurrency(
      codes,
      String(
        data.originalDisplayCurrency
        ?? data.original_display_currency
        ?? conversion?.originalCurrency
        ?? conversion?.original_currency
        ?? "",
      ),
    );
  }, [accountOptions, defaultTransactionCurrency, isEditMode, initialData]);

  // Local state for UI elements and form handling
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [scheduleType, setScheduleType] = useState<ScheduleTypeEnum>(
    ScheduleTypeEnum.ONE_TIME
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Track whether form has been submitted (for validation display)
  const [formSubmitted, setFormSubmitted] = useState(false);
  const [entityName, setEntityName] = useState(initialData?.entityName || "");
  
  // Store draftId separately since it's not part of the form values
  const [draftId, setDraftId] = useState<string | undefined>(initialData?.draftId);
  
  // Helper function to filter schedule types for income
  const getValidIncomeScheduleType = (scheduleType?: ScheduleTypeEnum): ScheduleTypeEnum.ONE_TIME | ScheduleTypeEnum.REPEAT => {
    if (scheduleType === ScheduleTypeEnum.REPEAT) {
      return ScheduleTypeEnum.REPEAT;
    }
    return ScheduleTypeEnum.ONE_TIME; // Default for ONE_TIME or INSTALLMENT
  };

  // Form state management
  const [formState, setFormState] = useState<IncomeFormValues>({
    amount:
      prefillAmount
      || (initialData?.amount != null
        ? signedTransactionFormAmountString(
          initialData.amount,
          initialData.bookedAmount,
        )
        : ""),
    description: initialData?.description || "",
    ...paymentReferenceFieldsFrom(initialData),
    categoryName: initialData
      ? categoryPickerValueFromReceiptOrTransaction(
          {
            categoryId: initialData.categoryId,
            subcategoryId: initialData.subcategoryId,
            categoryName: initialData.categoryName,
          },
          categoryOptions,
        )
      : "",
    accountName: initialData?.accountName || "",
    scheduleType: getValidIncomeScheduleType(initialData?.scheduleType),
    repeatInterval: initialData?.repeatInterval || "",
    file: initialData?.file || null,
  });

  const selectedAccount = accountOptions.find((a) => a.value === formState.accountName);
  const accountLedgerCurrency =
    selectedAccount != null ? selectedAccount.currency ?? null : null;
  const editBookedCurrency =
    isEditMode && initialData
      ? String(
          (initialData as { amountCurrency?: string; amount_currency?: string })
            .amountCurrency ??
            (initialData as { amount_currency?: string }).amount_currency ??
            "",
        ).trim() || null
      : null;
  const accountCurrencyDiffersFromSpace =
    accountLedgerCurrency != null &&
    accountLedgerCurrency !== effectiveSpaceCurrency;

  const editLockedAccountLedgerCurrencyValue = useMemo(
    () =>
      editLockedAccountLedgerCurrency(
        isEditMode,
        initialData?.accountName,
        accountOptions,
        effectiveSpaceCurrency,
      ),
    [isEditMode, initialData?.accountName, accountOptions, effectiveSpaceCurrency],
  );

  const selectedAccountCurrencyForChip =
    accountLedgerCurrency ?? effectiveSpaceCurrency;

  const initialAmountCurrency =
    defaultTransactionCurrency && amountCurrencyOptions.includes(defaultTransactionCurrency)
      ? defaultTransactionCurrency
      : selectedAccountCurrencyForChip;

  // In edit mode with conversion, show original currency (e.g. PLN) from the start so the label is correct
  const [amountCurrency, setAmountCurrency] = useState(() => {
    if (isEditMode && initialData) {
      const d = initialData as unknown as Record<string, unknown>;
      const orig = d.originalDisplayCurrency ?? d.original_display_currency;
      if (orig != null && String(orig).trim() !== "") return String(orig);
      const conv = (d.currencyConversion ?? d.currency_conversion) as Record<string, unknown> | undefined;
      const fromConv = conv?.originalCurrency ?? conv?.original_currency;
      if (fromConv != null && String(fromConv).trim() !== "") return String(fromConv);
    }
    return initialAmountCurrency;
  });
  const [conversionSnapshot, setConversionSnapshot] =
    useState<ConversionSnapshot | null>(() => {
      if (!isEditMode || !initialData) return null;
      const d = initialData as any;
      const rawConv = d.currencyConversion ?? d.currency_conversion;
      const origCur = d.originalDisplayCurrency ?? d.original_display_currency;
      if (!rawConv && origCur == null) return null;
      const originalCurrency =
        origCur != null && String(origCur).trim() !== ""
          ? String(origCur)
          : String((rawConv as any)?.originalCurrency ?? (rawConv as any)?.original_currency ?? "");
      if (!originalCurrency) return null;
      const exchangeRate = Number((rawConv as any)?.exchange_rate ?? (rawConv as any)?.exchangeRate ?? 1);
      const source = (rawConv as any)?.source ?? "manual";
      const exchangeRateSource = (source === "auto" || source === "recent" ? source : "manual") as "auto" | "manual" | "recent";
      const targetCurrency = String(
        (rawConv as any)?.converted_currency ??
          (rawConv as any)?.convertedCurrency ??
          "",
      ).trim();
      return {
        originalCurrency,
        targetCurrency: targetCurrency || originalCurrency,
        exchangeRate,
        exchangeRateSource,
      };
    });

  const amountPickerTargetCurrency = useMemo(
    () =>
      resolveAmountPickerTargetCurrency({
        amountCurrency,
        accountLedgerCurrency,
        editBookedCurrency,
        effectiveSpaceCurrency,
        isEditMode,
      }),
    [
      amountCurrency,
      accountLedgerCurrency,
      editBookedCurrency,
      effectiveSpaceCurrency,
      isEditMode,
    ],
  );

  const hadStoredConversion = useMemo(
    () =>
      isEditMode &&
      transactionHadStoredConversion(
        initialData as unknown as Record<string, unknown> | undefined,
      ),
    [isEditMode, initialData],
  );

  const amountPickerInitialConversion = useMemo(() => {
    if (
      !shouldUseStoredConversionForPreview({
        isEditMode,
        hadStoredConversion,
        conversionSnapshot,
        amountCurrency,
        targetCurrency: amountPickerTargetCurrency,
        accountLedgerCurrency,
        effectiveSpaceCurrency,
      })
    ) {
      return undefined;
    }

    return conversionSnapshot ?? undefined;
  }, [
    isEditMode,
    hadStoredConversion,
    conversionSnapshot,
    amountPickerTargetCurrency,
    accountLedgerCurrency,
    effectiveSpaceCurrency,
  ]);

  const showAmountFxInEdit = shouldShowAmountFxInEdit({
    isEditMode,
    conversionSnapshot,
    amountCurrency,
    targetCurrency: amountPickerTargetCurrency,
  });

  useEffect(() => {
    if (!conversionSnapshot) return;

    const targetMismatch =
      amountPickerTargetCurrency != null &&
      !conversionSnapshotMatchesTarget(
        conversionSnapshot,
        amountPickerTargetCurrency,
      );
    const amountMismatch = !conversionSnapshotMatchesAmountCurrency(
      conversionSnapshot,
      amountCurrency,
    );

    if (targetMismatch || amountMismatch) {
      setConversionSnapshot(null);
    }
  }, [amountPickerTargetCurrency, amountCurrency, conversionSnapshot]);

  const defaultCurrencySetRef = useRef(false);
  useEffect(() => {
    if (defaultCurrencySetRef.current) return;
    // Do not overwrite with space/default currency when editing a transaction that has original currency (conversion)
    if (isEditMode && initialData) {
      const d = initialData as any;
      const hasOriginal =
        (d.originalDisplayCurrency ?? d.original_display_currency) != null ||
        (d.currencyConversion ?? d.currency_conversion) != null;
      if (hasOriginal) return;
      const bookedCcy = d.amountCurrency ?? d.amount_currency;
      if (bookedCcy != null && String(bookedCcy).trim() !== "") return;
    }
    if (
      defaultTransactionCurrency &&
      amountCurrencyOptions.includes(defaultTransactionCurrency)
    ) {
      setAmountCurrency(defaultTransactionCurrency);
      defaultCurrencySetRef.current = true;
    }
  }, [defaultTransactionCurrency, amountCurrencyOptions, isEditMode, initialData]);

  // Do not sync amountCurrency to selected account when account changes.
  // The user's chosen transaction currency should persist so the API
  // receives that currency and uses it for calculations/conversion.

  // Number input hook for amount field
  const amountInput = useNumberInput({
    initialValue: formState.amount,
    onValueChange: (cleanValue) => {
      handleFieldChange("amount", cleanValue.toString());
      onPrefillAmountChange?.(cleanValue !== 0 ? String(cleanValue) : "");
    },
  });
  
  // Tax calculator integration: use amount in PHP (converted output when applicable)
  const rawAmount = numberFormatting.cleanForBackend(formState.amount);
  const grossIncome =
    amountCurrency === "PHP"
      ? rawAmount
      : conversionSnapshot && accountLedgerCurrency === "PHP"
        ? rawAmount * conversionSnapshot.exchangeRate
        : 0;
  const [taxCalculation, setTaxCalculation] = useState({
    grossIncome: 0,
    sssContribution: 0,
    philhealthContribution: 0,
    pagibigContribution: 0,
    incomeTax: 0,
    totalDeductions: 0,
    netIncome: 0
  });
  
  // Deduction options state
  const [deductTaxes, setDeductTaxes] = useState(false);
  const [deductContributions, setDeductContributions] = useState(false);
  
  // Form errors
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({});
  
  // Initialize formState from initialData
  const prevInitialDataRef = React.useRef<UpdateTransactionType | undefined>(undefined);
  const hadAttachmentOnLoadRef = useRef(false);

  useEffect(() => {
    if (initialData?.file) {
      hadAttachmentOnLoadRef.current = true;
    }
  }, [initialData?.file]);

  useEffect(() => {
    // Helper to get a valid income schedule type (only ONE_TIME or REPEAT)
    const getValidIncomeScheduleType = (scheduleType?: ScheduleTypeEnum): ScheduleTypeEnum.ONE_TIME | ScheduleTypeEnum.REPEAT => {
      if (scheduleType === ScheduleTypeEnum.INSTALLMENT) {
        return ScheduleTypeEnum.ONE_TIME; // Default to ONE_TIME if installment (not supported for income)
      }
      return scheduleType === ScheduleTypeEnum.REPEAT ? ScheduleTypeEnum.REPEAT : ScheduleTypeEnum.ONE_TIME;
    };

    const data = initialData as Record<string, unknown> | undefined;
    const rawConv = data
      ? (data.currency_conversion ?? (initialData as any).currencyConversion) as Record<string, unknown> | undefined
      : undefined;

    const originalAmount =
      data?.original_display_amount ?? (data as any)?.originalDisplayAmount;
    const originalCurrency =
      data?.original_display_currency ?? (data as any)?.originalDisplayCurrency;
    const hasOriginal = originalAmount != null && originalCurrency != null && String(originalCurrency).trim() !== "";

    if (initialData && (initialData !== prevInitialDataRef.current)) {
      const rawInitialAmount = hasOriginal
        ? originalAmount
        : rawConv != null
          ? (rawConv as any).original_amount ?? (rawConv as any).originalAmount ?? initialData.amount ?? ""
          : (initialData.amount ?? "");

      const initialAmount = signedTransactionFormAmountString(
        rawInitialAmount,
        hasOriginal || rawConv != null
          ? rawInitialAmount
          : initialData.bookedAmount ?? rawInitialAmount,
      );

      const displayCurrency = hasOriginal
        ? String(originalCurrency)
        : rawConv != null
          ? String((rawConv as any).original_currency ?? (rawConv as any).originalCurrency ?? effectiveSpaceCurrency)
          : effectiveSpaceCurrency;
      const useConversion = hasOriginal || (rawConv != null);

      setFormState({
        amount: initialAmount,
        description: initialData.description || "",
        ...paymentReferenceFieldsFrom(initialData),
        categoryName: categoryPickerValueFromReceiptOrTransaction(
          {
            categoryId: initialData.categoryId,
            subcategoryId: initialData.subcategoryId,
            categoryName: initialData.categoryName,
          },
          categoryOptions,
        ),
        accountName: initialData.accountName || "",
        scheduleType: getValidIncomeScheduleType(initialData.scheduleType),
        repeatInterval: initialData.repeatInterval || "",
        file: initialData.file || null,
      });
      setEntityName(initialData.entityName || "");
      const nextTagIds =
        initialData.tags?.map((tag) => tag.id) ?? initialData.tagIds ?? [];
      const hasTagsInPayload =
        (initialData.tags?.length ?? 0) > 0 ||
        (initialData.tagIds?.length ?? 0) > 0;
      if (hasTagsInPayload) {
        setSelectedTagIds(nextTagIds);
      }

      amountInput.setDisplayValue(
        initialAmount ? numberFormatting.formatForInput(initialAmount) : ""
      );
      setScheduleType(getValidIncomeScheduleType(initialData.scheduleType));

      if (useConversion) {
        const editAccount = accountOptions.find(
          (a) => a.value === initialData.accountName,
        );
        setAmountCurrency(displayCurrency);
        setConversionSnapshot({
          originalCurrency: displayCurrency,
          targetCurrency: String(
            (rawConv as any)?.converted_currency ??
              (rawConv as any)?.convertedCurrency ??
              editAccount?.currency ??
              effectiveSpaceCurrency,
          ),
          exchangeRate: Number((rawConv as any)?.exchange_rate ?? (rawConv as any)?.exchangeRate ?? 1),
          exchangeRateSource: ((rawConv as any)?.source ?? "manual") as "auto" | "manual" | "recent",
        });
      } else {
        const apiCcy =
          (initialData as any).amountCurrency ??
          (initialData as any).amount_currency;
        if (apiCcy != null && String(apiCcy).trim() !== "") {
          setAmountCurrency(String(apiCcy));
        } else {
          setAmountCurrency(
            resolvePrefillAmountCurrency({
              defaultTransactionCurrency,
              amountCurrencyCodes: amountCurrencyOptions,
              accountName: initialData.accountName,
              accounts: accountOptions,
              spaceCurrency: effectiveSpaceCurrency,
            })
          );
        }
        setConversionSnapshot(null);
      }

      if (initialData.date) {
        setDate(new Date(initialData.date));
      }

      prevInitialDataRef.current = initialData;
    } else if (!initialData && prevInitialDataRef.current) {
      // If initialData becomes undefined and it was previously set, clear the form
      setFormState({
        amount: "",
        description: "",
        ...emptyPaymentReferenceFields(),
        categoryName: "",
        accountName: "",
        scheduleType: ScheduleTypeEnum.ONE_TIME,
        repeatInterval: "",
        file: null,
      });
      setEntityName("");
      amountInput.reset();
      setDate(undefined);
      setShowCustomAccountInput(false);
      setScheduleType(ScheduleTypeEnum.ONE_TIME);
      setFormSubmitted(false);
      setConversionSnapshot(null);
      prevInitialDataRef.current = undefined;
    }
  }, [initialData, initialData?.file, categoryOptions]);

  useEffect(() => {
    if (!initialData || categoryOptions.length === 0) {
      return;
    }

    const resolved = categoryPickerValueFromReceiptOrTransaction(
      {
        categoryId: initialData.categoryId,
        subcategoryId: initialData.subcategoryId,
        categoryName: initialData.categoryName,
      },
      categoryOptions,
    );

    if (!resolved || parseCategoryPickerValue(formState.categoryName)) {
      return;
    }

    if (resolved !== formState.categoryName) {
      handleFieldChange("categoryName", resolved);
    }
  }, [categoryOptions, initialData?.categoryId, initialData?.categoryName, initialData?.subcategoryId]);

  // Form validation
  const validateForm = () => {
    try {
      incomeFormSchema.parse(formState);
      setFormErrors({});
      return true;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string[]> = {};
        error.errors.forEach((err) => {
          const path = err.path[0] as string;
          if (!errors[path]) errors[path] = [];
          errors[path].push(err.message);
        });
        setFormErrors(errors);
      }
      return false;
    }
  };
  
  // Handle field changes
  const handleFieldChange = (field: keyof IncomeFormValues, value: any) => {
    setFormState((prev) => ({
      ...prev,
      [field]: value
    }));
    
    // Special handling for schedule type
    if (field === "scheduleType") {
      setScheduleType(value as ScheduleTypeEnum);
    }
    
    // If form has been submitted once, validate on change to provide immediate feedback
    if (formSubmitted) {
      validateForm();
    }
  };
  
  // Handle form submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (editingLockedReason) {
      return;
    }
    
    // Mark form as submitted to show validation errors
    setFormSubmitted(true);
    
    if (!validateForm()) {
      return;
    }
    
    setIsSubmitting(true);
    
    if (!date) {
      toast.error("Please select a date");
      setIsSubmitting(false);
      return;
    }

    if (
      createTransactionNeedsConversion({
        amountCurrency,
        targetCurrency: amountPickerTargetCurrency,
      }) &&
      !conversionSnapshot
    ) {
      toast.error("Exchange rate is still loading. Please wait a moment and try again.");
      setIsSubmitting(false);
      return;
    }

    if (
      transactionNeedsConversion({
        amountCurrency,
        targetCurrency: amountPickerTargetCurrency,
      }) &&
      conversionSnapshot &&
      !conversionSnapshotMatchesTarget(conversionSnapshot, amountPickerTargetCurrency)
    ) {
      toast.error(
        "Exchange rate does not match the selected account. Wait for the rate to refresh or re-open the Rates picker.",
      );
      setIsSubmitting(false);
      return;
    }
    
    let transactionCreated = false;

    try {
      // Backend expects amount always in space currency; it converts to account currency when needed.
      let amountToUse: string = String(numberFormatting.cleanForBackend(formState.amount));
      if (effectiveSpaceCurrency === "PHP" && (deductTaxes || deductContributions) && taxCalculation) {
        amountToUse = String(taxCalculation.netIncome);
      }

      const categoryFields = buildTransactionCategoryFields(
        formState.categoryName,
        categoryOptions,
      );

      const fileFields = buildTransactionFileUpdateFields({
        isEditMode,
        hadAttachmentOnLoad: hadAttachmentOnLoadRef.current,
        file: formState.file,
        initialFile: initialData?.file ?? null,
      });

      const transactionData = {
        amount: Number(amountToUse),
        description: formState.description?.trim() ?? "",
        ...paymentReferencePayload(formState),
        transactionType: "income" as const,
        ...categoryFields,
        accountName: formState.accountName,
        date: format(date, "yyyy-MM-dd"),
        scheduleType: formState.scheduleType,
        ...(formState.scheduleType === ScheduleTypeEnum.REPEAT && {
          repeatInterval: formState.repeatInterval
        }),
        ...fileFields,
        ...(draftId && { draftId }),
        ...(conversionSnapshot && {
          original_currency: conversionSnapshot.originalCurrency,
          exchange_rate: conversionSnapshot.exchangeRate,
          exchange_rate_source: conversionSnapshot.exchangeRateSource,
        }),
        ...(isEditMode
          ? { entityName: entityName.trim() }
          : entityName.trim()
            ? { entityName: entityName.trim() }
            : {}),
        tagIds: selectedTagIds,
        ...(selectedTagIds.length > 0
          ? {
              tags: availableTags.filter((tag) => selectedTagIds.includes(tag.id)),
            }
          : {}),
      };
      
      let response;
      
      if (isEditMode && id) {
        // Update existing transaction - pass the data to parent for scope handling
        const submitData = { ...transactionData, id, scheduleType: formState.scheduleType };
        response = await onSubmitSuccess?.(submitData);
        return; // Let parent handle the actual update
      } else {
        // Optimistic: patch list immediately after client validation; sync in background.
        response = await createTransactionLocalFirst(
          api,
          {
            spaceId: spaceCode,
            data: transactionData,
            entryCurrency: amountCurrency,
            spaceCurrency: effectiveSpaceCurrency,
          },
          {
            queryClient,
            waitForSync: false,
          },
        );
        transactionCreated = true;
        celebrateIncomeCreated();
        toast.success("Income created successfully");
        void response.syncPromise.then((synced) => {
          if (synced.pendingSync) {
            toast.message("Income saved on this device. Will sync when online.");
          }
        }).catch((error) => {
          const fieldErrors = extractFieldErrors(error);
          toast.error(
            fieldErrors.detail || "Failed to create income. Please try again.",
          );
        });
      }
      
      // Call onSubmitSuccess callback to notify parent component
      if (onSubmitSuccess && !isEditMode) {
        onSubmitSuccess(response);
      }
      
      // Reset form only if not in edit mode (edit mode closes dialog)
      if (!isEditMode) {
        setFormState({
          amount: "",
          description: "",
          ...emptyPaymentReferenceFields(),
          categoryName: "",
          accountName: "",
          scheduleType: ScheduleTypeEnum.ONE_TIME,
          repeatInterval: "",
          file: null,
        });
        setEntityName("");
        // Reset number input hook
        amountInput.reset();
        setConversionSnapshot(null);
        setDate(undefined);
        setShowCustomAccountInput(false);
        setScheduleType(ScheduleTypeEnum.ONE_TIME);
        setFormSubmitted(false); // Reset the form submission flag
      }
      
    } catch (error) {
      console.error('Error creating income:', error);
      if (transactionCreated) {
        return;
      }
      const fieldErrors = extractFieldErrors(error);
      
      toast.error(fieldErrors.detail || `Failed to create income. Please try again.`);
    } finally {
      setIsSubmitting(false);
    }
  };
  
  // Handle file change
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFormState(prev => ({ ...prev, file }));
      if (onFileUpdate) onFileUpdate(file); // Notify parent of file change
    } else {
      setFormState(prev => ({ ...prev, file: null }));
      if (onFileUpdate) onFileUpdate(null); // Notify parent of file removal
    }
  };

  // Handle file removal
  const handleRemoveFile = () => {
    setFormState(prev => ({ ...prev, file: null }));
    if (onFileUpdate) onFileUpdate(null); // Notify parent of file removal
  };

  // Handle category creation
  const handleCategoryCreated = (categoryName: string) => {
    if (categoryName) {
      handleFieldChange("categoryName", categoryName);
      if (onAddCustomCategory) onAddCustomCategory(categoryName);
    }
  };

  // Handle account creation
  const handleAccountCreated = (accountName: string) => {
    if (accountName) {
      handleFieldChange("accountName", accountName);
      if (onAddCustomAccount) onAddCustomAccount(accountName);
    }
  };

  const maxDate = endOfMonth(new Date());
  const currentYear = new Date().getFullYear();
  const attachmentBaseline = useAttachmentDirtyBaseline(
    initialData?.id,
    initialData?.file,
  );
  const hasUnsavedEdit = isEditSnapshotDirty(
    isEditMode && Boolean(initialData),
    {
      date: dateDirtySignature(date),
      amount: amountDirtySignature(amountInput.displayValue),
      amountCurrency,
      description: formState.description || "",
      checkNumber: formState.checkNumber || "",
      checkBank: formState.checkBank || "",
      checkDate: formState.checkDate || "",
      referenceNumber: formState.referenceNumber || "",
      categoryName: formState.categoryName || "",
      accountName: formState.accountName || "",
      scheduleType: formState.scheduleType,
      repeatInterval: formState.repeatInterval || "",
      entityName,
      tagIds: tagIdsDirtySignature(selectedTagIds),
      file: fileDirtySignature(formState.file),
      conversion: conversionDirtySignature(conversionSnapshot),
      deductTaxes: String(deductTaxes),
      deductContributions: String(deductContributions),
    },
    {
      date: dateDirtySignature(
        initialData?.date ? new Date(initialData.date) : undefined,
      ),
      amount: amountDirtySignature(
        (initialData as { originalDisplayAmount?: unknown } | undefined)
          ?.originalDisplayAmount
        ?? (initialData as { original_display_amount?: unknown } | undefined)
          ?.original_display_amount
        ?? initialData?.currencyConversion?.originalAmount
        ?? initialData?.amount,
      ),
      amountCurrency:
        String(
          (initialData as { originalDisplayCurrency?: string } | undefined)
            ?.originalDisplayCurrency
          ?? (initialData as { original_display_currency?: string } | undefined)
            ?.original_display_currency
          ?? initialData?.currencyConversion?.originalCurrency
          ?? (initialData as { amountCurrency?: string } | undefined)
            ?.amountCurrency
          ?? amountCurrency,
        ),
      description: initialData?.description || "",
      checkNumber: initialData?.checkNumber || "",
      checkBank: initialData?.checkBank || "",
      checkDate: initialData?.checkDate || "",
      referenceNumber: initialData?.referenceNumber || "",
      categoryName:
        categoryPickerValueFromReceiptOrTransaction(
          {
            categoryId: initialData?.categoryId,
            subcategoryId: initialData?.subcategoryId,
            categoryName: initialData?.categoryName,
          },
          categoryOptions,
        ) || initialData?.categoryName || "",
      accountName: initialData?.accountName || "",
      scheduleType: getValidIncomeScheduleType(initialData?.scheduleType),
      repeatInterval: initialData?.repeatInterval || "",
      entityName: initialData?.entityName || "",
      tagIds: tagIdsDirtySignature(
        initialData?.tags?.map((tag) => tag.id) ?? initialData?.tagIds ?? [],
      ),
      file: attachmentBaseline,
      conversion: conversionDirtySignature(
        initialData?.currencyConversion
          ? {
              originalCurrency: initialData.currencyConversion.originalCurrency,
              targetCurrency: initialData.currencyConversion.convertedCurrency,
              exchangeRate: initialData.currencyConversion.exchangeRate,
              exchangeRateSource:
                (initialData.currencyConversion.source as ConversionSnapshot["exchangeRateSource"])
                || "manual",
            }
          : null,
      ),
      deductTaxes: "false",
      deductContributions: "false",
    },
  );

  useLayoutEffect(() => {
    onDirtyChange?.(hasUnsavedEdit);
  }, [hasUnsavedEdit, onDirtyChange]);

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Scroll on a div — fieldset ignores overflow-y in most browsers. */}
      <div className={pinnedFormScrollAreaClassName}>
      <fieldset
        disabled={Boolean(editingLockedReason)}
        className="min-w-0 space-y-4 border-0 p-0 m-0 disabled:pointer-events-none disabled:opacity-70"
      >
        {/* Income Form Essential Fields - Date on first row, Amount on second row. */}
        <div data-tutorial-target="income-form" className="grid grid-cols-1 gap-4">
          <div className="space-y-2 min-w-0">
            <Label htmlFor="date" className="text-sm">Date</Label>
            <CalendarPopover
              modal
              open={datePickerOpen}
              onOpenChange={setDatePickerOpen}
              trigger={
                <Button variant={"outline"} className="w-full justify-start text-left font-normal text-sm">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "MMM d, yyyy") : <span className="text-sm">Pick a date</span>}
                </Button>
              }
            >
              <Calendar
                mode="single"
                selected={date}
                onSelect={(d) => {
                  setDate(d);
                  if (d) setDatePickerOpen(false);
                }}
                autoFocus
                toDate={maxDate}
                toYear={currentYear}
                defaultMonth={date || new Date()}
              />
            </CalendarPopover>
          </div>

          {/* Amount + currency + rates - own row */}
          <div className="space-y-2 min-w-0">
          <AmountWithRatePicker
            id="amount"
            label="Amount"
            amountDisplayValue={amountInput.displayValue}
            onAmountChange={(value) => amountInput.handleInputChange(value)}
            fromCurrency={amountCurrency}
            onFromCurrencyChange={setAmountCurrency}
            toCurrency={amountPickerTargetCurrency}
            amountCurrencyOptions={amountCurrencyOptions}
            accountOptions={accountOptions}
            errors={formSubmitted && formErrors.amount ? formErrors.amount : []}
            placeholder="0.00"
            inputClassName={
              formSubmitted && formErrors.amount
                ? "border-red-800 focus-visible:ring-red-800"
                : ""
            }
            lockFromCurrency={false}
            hideRatePicker={isEditMode && !showAmountFxInEdit}
            previewOnly={false}
            onConversionChange={setConversionSnapshot}
            date={date ? format(date, "yyyy-MM-dd") : undefined}
            initialConversion={amountPickerInitialConversion}
          />
          </div>

          {/* Deduction Options - only for PHP (Philippines tax/contributions) */}
          {effectiveSpaceCurrency === "PHP" && (
            <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  data-tutorial-target="deduct-taxes"
                  onClick={() => setDeductTaxes(!deductTaxes)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-medium transition-colors duration-200",
                    deductTaxes
                      ? "bg-primary text-primary-foreground border border-primary shadow-md"
                      : "bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 dark:bg-input/30 dark:text-muted-foreground dark:border-0 dark:hover:bg-input/50",
                  )}
                >
                  Deduct Taxes
                </button>
                <button
                  type="button"
                  data-tutorial-target="deduct-contributions"
                  onClick={() => setDeductContributions(!deductContributions)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-medium transition-colors duration-200",
                    deductContributions
                      ? "bg-primary text-primary-foreground border border-primary shadow-md"
                      : "bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200 dark:bg-input/30 dark:text-muted-foreground dark:border-0 dark:hover:bg-input/50",
                  )}
                >
                  Deduct Contributions
                </button>
            </div>
          )}
        </div>

         {/* Tax Calculator - Philippines only */}
         {effectiveSpaceCurrency === "PHP" && (deductTaxes || deductContributions) && (
           <div className="w-full animate-in slide-in-from-top-2 fade-in duration-300">
             <PhilippinesTaxCalculator 
               grossIncome={grossIncome}
               deductTaxes={deductTaxes}
               deductContributions={deductContributions}
               onCalculationChange={setTaxCalculation}
               className="w-full"
             />
           </div>
         )}

        <TransactionDescriptionField
          id="description"
          value={formState.description || ""}
          onChange={(value) => handleFieldChange("description", value)}
          categoryName={formState.categoryName}
          transactionType="income"
        />

        <GridPicker
          pickerKind="category"
          label="Income Category"
          value={formState.categoryName}
          onChange={(v) => handleFieldChange("categoryName", v)}
          categories={categoryOptions}
          error={formSubmitted && formErrors.categoryName ? formErrors.categoryName : undefined}
          categoryType={CategoryTypeEnum.INCOME}
          onCategoryCreated={handleCategoryCreated}
          disabled={isCategoryLockedForEdit}
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Account Field */}
          <div className="space-y-2 min-w-0">
            <GridPicker
              pickerKind="account"
              label="Account"
              triggerId="accountName"
              value={formState.accountName}
              onChange={(accountName) => handleFieldChange("accountName", accountName)}
              accounts={accountOptions}
              error={
                formSubmitted && formErrors.accountName
                  ? formErrors.accountName
                  : undefined
              }
              onAccountCreated={handleAccountCreated}
              allowInlineCreate={!isEditMode}
              isOptionDisabled={(acc) =>
                isAccountSelectOptionDisabledForEdit(
                  isEditMode,
                  editLockedAccountLedgerCurrencyValue,
                  acc,
                  effectiveSpaceCurrency,
                )
              }
            />
            {accountCurrencyDiffersFromSpace && selectedAccount?.currency && (
              <p className="text-xs text-muted-foreground mt-1">
                Account currency: {selectedAccount.currency} (differs from space: {effectiveSpaceCurrency})
              </p>
            )}
          </div>

          <TransactionEntityField
            id="income-entity"
            kind="payer"
            value={entityName}
            onChange={setEntityName}
          />
        </div>

        <TransactionScheduleFields
          scheduleType={formState.scheduleType}
          onScheduleTypeChange={(value) => handleFieldChange("scheduleType", value)}
          scheduleTypeOptions={BASIC_SCHEDULE_TYPE_OPTIONS}
          repeatInterval={formState.repeatInterval}
          onRepeatIntervalChange={(value) => handleFieldChange("repeatInterval", value)}
          showRepeatInterval={scheduleType === ScheduleTypeEnum.REPEAT}
          scheduleTypeErrors={formSubmitted ? formErrors.scheduleType : undefined}
          repeatIntervalErrors={formSubmitted ? formErrors.repeatInterval : undefined}
        />

        <TagMultiPicker
          tags={availableTags}
          value={selectedTagIds}
          onChange={setSelectedTagIds}
          onCreateTag={async (name, color) => {
            const created = await createTag({ name, color });
            const id = created?.data?.id as string | undefined;
            if (id) {
              return { id, name, color };
            }
            return undefined;
          }}
          disabled={Boolean(editingLockedReason)}
        />

        <FileUploadField
          file={formState.file}
          onFileChange={handleFileChange}
          onRemoveFile={handleRemoveFile}
        />

        <PaymentReferenceFields
          idPrefix="income"
          values={formState}
          onChange={(field, value) => handleFieldChange(field, value)}
        />

      </fieldset>
      </div>

      <StickyFormActions>
        <div>
          {isEditMode && onDelete && (
            <DeleteButton
              onClick={(e) => {
                e.preventDefault();
                onDelete();
              }}
              disabled={isSubmitting || Boolean(editingLockedReason)}
              title={editingLockedReason ?? "Delete transaction"}
            />
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting} className="text-sm">
            Cancel
          </Button>
          <Button 
            type="submit" 
            className="bg-primary hover:bg-primary/80 text-sm" 
            disabled={
              isSubmitting
              || Boolean(editingLockedReason)
              || (isEditMode && !hasUnsavedEdit)
            }
            title={
              editingLockedReason
              ?? (isEditMode && !hasUnsavedEdit ? "No changes to save" : undefined)
            }
          >
            {isSubmitting ? (isEditMode ? "Updating Income..." : "Adding Income...") : (isEditMode ? "Update Income" : "Add Income")}
          </Button>
        </div>
      </StickyFormActions>
    </form>
  );
};

export default IncomeForm;
