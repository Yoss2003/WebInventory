import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface SunatConfiguration {
  issuerRuc: string;
  environment: 'Beta' | 'Production';
  invoiceSeries: string;
  receiptSeries: string;
  nextInvoiceNumber: number;
  nextReceiptNumber: number;
  fiscalAddress: string;
  ubigeo: string;
  department: string;
  province: string;
  district: string;
  igvRate: number;
  hasCredentials: boolean;
  isConfigurationComplete: boolean;
  isEnabled: boolean;
}

export interface SunatDocumentStatus {
  id: number;
  saleId: number;
  documentType: '01' | '03';
  series: string;
  number: number;
  status: string;
  responseCode?: string | null;
  responseMessage?: string | null;
  lastError?: string | null;
  attemptCount: number;
  createdAtUtc: string;
  submittedAtUtc?: string | null;
  acceptedAtUtc?: string | null;
  hasCdr: boolean;
  hasSignedXml: boolean;
}

export interface SunatDocumentFilters {
  documentType?: string;
  status?: string;
  createdFromUtc?: string;
  createdToUtc?: string;
  submittedFromUtc?: string;
  submittedToUtc?: string;
}

export interface SaveSunatConfiguration extends Omit<SunatConfiguration, 'issuerRuc' | 'igvRate' | 'hasCredentials' | 'isConfigurationComplete'> {
  solUser?: string;
  solPassword?: string;
  certificatePfxBase64?: string;
  certificatePassword?: string;
}

@Injectable({ providedIn: 'root' })
export class SunatBillingService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/SunatBilling`;

  getConfiguration(): Observable<SunatConfiguration> {
    return this.http.get<SunatConfiguration>(`${this.url}/configuration`);
  }

  saveConfiguration(body: SaveSunatConfiguration): Observable<SunatConfiguration> {
    return this.http.put<SunatConfiguration>(`${this.url}/configuration`, body);
  }

  getDocuments(filters: SunatDocumentFilters = {}): Observable<SunatDocumentStatus[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<SunatDocumentStatus[]>(`${this.url}/documents`, { params });
  }

  downloadCdr(id: number): Observable<Blob> {
    return this.http.get(`${this.url}/documents/${id}/cdr`, { responseType: 'blob' });
  }

  downloadXml(id: number): Observable<Blob> {
    return this.http.get(`${this.url}/documents/${id}/xml`, { responseType: 'blob' });
  }
}
