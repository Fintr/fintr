import { AxiosInstance, AxiosError } from 'axios';
import { formDataWithFile, isUploadableFile } from '@/utils/formUtils';

// Type for creating a new loan
export interface CreateLoanType {
  principalAmount: number;
  interestRate: number;
  date: string;
  loanType: 'borrowed' | 'lent';
  loanCategory?: string;
  entityName: string;
  accountName: string;
  loanTermMonths: number;
  description?: string;
  /** When false, the loan is tracked but the selected account balance is not changed (e.g. backdating an existing loan). */
  adjustsAccountBalance?: boolean;
  file?: File;
  fileId?: string;
  /** Client UUID for idempotent creates (offline outbox / retries). */
  clientMutationId?: string;
}

// Type for updating a loan (only notes and entity are editable)
export interface UpdateLoanType {
  id: string;
  entityName?: string;
  description?: string;
  loanCategory?: string;
  status?: 'active' | 'defaulted';
}

/**
 * Create a new loan
 * 
 * @param api - The authenticated API client
 * @param loanData - The loan data to create
 * @returns The created loan
 */
export const createLoan = async (
  api: AxiosInstance,
  loanData: CreateLoanType
) => {
  try {
    const shouldUseMultipart = isUploadableFile(loanData.file);

    // Transform frontend data to backend format
    const backendData = {
      principal_amount: loanData.principalAmount,
      interest_rate: loanData.interestRate,
      date: loanData.date,
      loan_type: loanData.loanType,
      ...(loanData.loanCategory ? { loan_category: loanData.loanCategory } : {}),
      entity_name: loanData.entityName,
      account_name: loanData.accountName,
      loan_term_months: loanData.loanTermMonths,
      description: loanData.description || '',
      adjusts_account_balance: loanData.adjustsAccountBalance !== false,
      ...(loanData.fileId && { file_id: loanData.fileId }),
      ...(loanData.clientMutationId && {
        client_mutation_id: loanData.clientMutationId,
      }),
      ...(shouldUseMultipart && { file: loanData.file })
    };

    // If there's a file, use FormData to handle the multipart/form-data request
    if (shouldUseMultipart) {
      const formData = formDataWithFile(backendData);
      const response = await api.post('/transactions/loans', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      
      return response.data;
    } else {
      // Regular JSON request without file
      const response = await api.post('/transactions/loans', backendData);
      return response.data;
    }
  } catch (error) {
    // Handle different error structures
    const axiosError = error as AxiosError;
    
    if (axiosError.response?.data) {
      // Pass through the structured error response for field validation handling
      throw axiosError.response.data;
    }
    
    // Log and rethrow generic errors
    console.error('Error creating loan:', error);
    throw new Error('Failed to create loan');
  }
};

/**
 * Update a loan
 * 
 * @param api - The authenticated API client
 * @param loanData - The loan data to update
 * @returns The updated loan
 */
export const updateLoan = async (
  api: AxiosInstance,
  loanData: UpdateLoanType
) => {
  try {
    const backendData: Record<string, string> = {};

    if (loanData.entityName !== undefined) {
      backendData.entity_name = loanData.entityName;
    }

    if (loanData.description !== undefined) {
      backendData.description = loanData.description;
    }

    if (loanData.loanCategory !== undefined) {
      backendData.loan_category = loanData.loanCategory;
    }

    if (loanData.status !== undefined) {
      backendData.status = loanData.status;
    }

    const response = await api.put(
      `/transactions/loans/${loanData.id}`,
      backendData
    );
    return response.data;
  } catch (error) {
    // Handle different error structures
    const axiosError = error as AxiosError;
    
    if (axiosError.response?.data) {
      // Pass through the structured error response for field validation handling
      throw axiosError.response.data;
    }
    
    // Log and rethrow generic errors
    console.error('Error updating loan:', error);
    throw new Error('Failed to update loan');
  }
};

/**
 * Delete a loan
 * 
 * @param api - The authenticated API client
 * @param loanId - The loan ID to delete
 * @returns Success response
 */
export const deleteLoan = async (
  api: AxiosInstance,
  loanId: string
) => {
  try {
    const response = await api.delete(`/transactions/loans/${loanId}`);
    return response.data;
  } catch (error) {
    // Handle different error structures
    const axiosError = error as AxiosError;
    
    if (axiosError.response?.data) {
      // Pass through the structured error response for field validation handling
      throw axiosError.response.data;
    }
    
    // Log and rethrow generic errors
    console.error('Error deleting loan:', error);
    throw new Error('Failed to delete loan');
  }
};
