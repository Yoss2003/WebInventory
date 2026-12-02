import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface CompanySettings {
  companyId: number;
  dateFormatId: number | null;
  timeZoneId: number | null;
  applyLateFee: boolean;
  lateFeePercentage: number | null;
  graceDays: number | null;
  smtpEmail: string | null;
  hasSmtpPassword: boolean;
  smtpApproverEmail: string | null;
  qrBilletera: string | null;
  configurationSource: string;
  legacyProfileCount: number;
  requiresLegacyReview: boolean;
}

export interface CompanySettingsWrite {
  dateFormatId: number | null;
  timeZoneId: number | null;
  applyLateFee: boolean;
  lateFeePercentage: number | null;
  graceDays: number | null;
  smtpEmail: string | null;
  smtpPassword: string;
  smtpApproverEmail: string | null;
  qrBilletera: string | null;
  clearSmtpPassword: boolean;
}

export interface CompanyDateFormatOption {
  id: number;
  formatName?: string | null;
}

export interface CompanyTimeZoneOption {
  id: number;
  timeZoneName?: string | null;
}

export interface CompanySettingsCatalogs {
  dateFormats: CompanyDateFormatOption[];
  timeZones: CompanyTimeZoneOption[];
}

export interface CompanySmtpTestRequest {
  email: string;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class CompanySettingsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/CompanySettings`;

  get(): Observable<CompanySettings> {
    return this.http.get<CompanySettings>(this.url, {
      headers: { 'Cache-Control': 'no-store' }
    });
  }

  loadCatalogs(): Observable<CompanySettingsCatalogs> {
    return forkJoin({
      dateFormats: this.http.get<CompanyDateFormatOption[]>(`${API_URL}/DateFormats`)
        .pipe(catchError(() => of([]))),
      timeZones: this.http.get<CompanyTimeZoneOption[]>(`${API_URL}/TimeZoneItems`)
        .pipe(catchError(() => of([])))
    });
  }

  save(settings: CompanySettingsWrite): Observable<void> {
    return this.http.put<void>(this.url, settings, {
      headers: { 'Cache-Control': 'no-store' }
    });
  }

  testSmtp(request: CompanySmtpTestRequest): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/test-smtp`, request);
  }
}
