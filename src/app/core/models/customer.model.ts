export interface Customer {
  id: number;
  documentNumber?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  customerType: CustomerType;
  commercialNotes?: string | null;
  registrationDate?: string | null;
  isActive: boolean;
  companyId: number;
  initial?: string;
}

export interface CustomerWrite {
  documentNumber: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  customerType: CustomerType;
  commercialNotes: string | null;
  registrationDate: string | null;
}

export type CustomerType =
  | 'regular' | 'frequent' | 'vip' | 'wholesale'
  | 'distributor' | 'business' | 'institutional' | 'other';

export const CUSTOMER_TYPE_OPTIONS: ReadonlyArray<{ value: CustomerType; label: string }> = [
  { value: 'regular', label: 'Regular' },
  { value: 'frequent', label: 'Frecuente' },
  { value: 'vip', label: 'VIP' },
  { value: 'wholesale', label: 'Mayorista' },
  { value: 'distributor', label: 'Distribuidor' },
  { value: 'business', label: 'Empresa' },
  { value: 'institutional', label: 'Institucional' },
  { value: 'other', label: 'Otro' }
];
