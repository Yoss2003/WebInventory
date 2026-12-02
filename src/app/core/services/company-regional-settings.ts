import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface CompanyRegionalSettings {
  companyId: number;
  dateFormatId: number | null;
  timeZoneId: number | null;
}

export interface RegionalDateFormatOption {
  id: number;
  formatName?: string | null;
}

export interface RegionalTimeZoneOption {
  id: number;
  timeZoneName?: string | null;
}

export interface CompanyRegionalFormat {
  dateFormat: string;
  timeZone: string | null;
}

const DEFAULT_FORMAT: CompanyRegionalFormat = {
  dateFormat: 'dd/MM/yyyy',
  timeZone: null
};

@Injectable({ providedIn: 'root' })
export class CompanyRegionalSettingsService {
  private readonly http = inject(HttpClient);
  readonly current = signal<CompanyRegionalFormat>({ ...DEFAULT_FORMAT });
  private readonly url = `${API_URL}/CompanySettings/regional`;

  load(): Observable<CompanyRegionalFormat> {
    return forkJoin({
      settings: this.http.get<CompanyRegionalSettings>(this.url, {
        headers: { 'Cache-Control': 'no-store' }
      }).pipe(catchError(() => of(null))),
      dateFormats: this.http.get<RegionalDateFormatOption[]>(`${API_URL}/DateFormats`)
        .pipe(catchError(() => of([]))),
      timeZones: this.http.get<RegionalTimeZoneOption[]>(`${API_URL}/TimeZoneItems`)
        .pipe(catchError(() => of([])))
    }).pipe(
      map(({ settings, dateFormats, timeZones }) => ({
        dateFormat: dateFormats.find(item => item.id === settings?.dateFormatId)
          ?.formatName?.trim() || DEFAULT_FORMAT.dateFormat,
        timeZone: timeZones.find(item => item.id === settings?.timeZoneId)
          ?.timeZoneName?.trim() || null
      })),
      tap(configuration => this.current.set(configuration))
    );
  }

  reset(): void {
    this.current.set({ ...DEFAULT_FORMAT });
  }
}
