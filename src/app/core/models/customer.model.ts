export interface Customer {
  id: number;
  documentNumber?: string | null;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  segment?: string | null;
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
  segment: string | null;
  commercialNotes: string | null;
  registrationDate: string | null;
}
