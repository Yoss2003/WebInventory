export type CustomerBenefitType =
  | 'percentage_discount' | 'fixed_discount' | 'preferential_price'
  | 'credit_terms' | 'free_item' | 'priority' | 'delivery' | 'points' | 'other';

export interface CustomerBenefit {
  id: number;
  customerId: number;
  companyId: number;
  name: string;
  benefitType: CustomerBenefitType;
  description?: string | null;
  value?: number | null;
  conditions?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  isActive: boolean;
  createdAtUtc: string;
}

export interface CustomerBenefitWrite {
  name: string;
  benefitType: CustomerBenefitType;
  description: string | null;
  value: number | null;
  conditions: string | null;
  validFrom: string | null;
  validUntil: string | null;
  isActive: boolean;
}

export interface CustomerPurchaseHistory {
  saleId: number;
  saleDate: string;
  paymentType: string;
  totalAmount: number;
  amountReceived: number;
  balance: number;
  customerName?: string | null;
  benefitName?: string | null;
}
