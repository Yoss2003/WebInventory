import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, of, tap } from 'rxjs';
import { API_URL } from '../config/api.config';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';

export interface UserPreferences {
  languageId: number | null;
  themeId: number | null;
  notificationId: number | null;
  dateFormatId: number | null;
  timeZoneId: number | null;
  showThumbnails: boolean;
  compactView: boolean;
}

export interface LanguageOption {
  id: number;
  languageName?: string | null;
}

export interface ThemeOption {
  id: number;
  themeName?: string | null;
}

export interface NotificationOption {
  id: number;
  notificationName?: string | null;
}

export interface DateFormatOption {
  id: number;
  formatName?: string | null;
}

export interface TimeZoneOption {
  id: number;
  timeZoneName?: string | null;
}

export interface UserPreferencesLoadResult {
  preferences: UserPreferences;
  languages: LanguageOption[];
  themes: ThemeOption[];
  notifications: NotificationOption[];
  dateFormats: DateFormatOption[];
  timeZones: TimeZoneOption[];
}

@Injectable({ providedIn: 'root' })
export class UserPreferencesService {
  private readonly http = inject(HttpClient);
  private readonly companyTheme = inject(CompanyThemeService);
  private readonly preferencesUrl = `${API_URL}/Profiles/me/preferences`;
  readonly currentPreferences = signal<UserPreferences | null>(null);

  getCurrent(): Observable<UserPreferences> {
    return this.http.get<UserPreferences>(this.preferencesUrl, {
      headers: { 'Cache-Control': 'no-store' }
    }).pipe(tap(preferences => this.applyPreferences(preferences)));
  }

  load(): Observable<UserPreferencesLoadResult> {
    return forkJoin({
      preferences: this.getCurrent(),
      languages: this.http.get<LanguageOption[]>(`${API_URL}/Languages`).pipe(catchError(() => of([]))),
      themes: this.http.get<ThemeOption[]>(`${API_URL}/Themes`).pipe(catchError(() => of([]))),
      notifications: this.http.get<NotificationOption[]>(`${API_URL}/Notifications`).pipe(catchError(() => of([]))),
      dateFormats: this.http.get<DateFormatOption[]>(`${API_URL}/DateFormats`).pipe(catchError(() => of([]))),
      timeZones: this.http.get<TimeZoneOption[]>(`${API_URL}/TimeZoneItems`).pipe(catchError(() => of([])))
    });
  }

  save(preferences: UserPreferences): Observable<void> {
    return this.http.put<void>(this.preferencesUrl, preferences, {
      headers: { 'Cache-Control': 'no-store' }
    }).pipe(tap(() => this.applyPreferences(preferences)));
  }

  applyPreferences(preferences: UserPreferences): void {
    this.currentPreferences.set({ ...preferences });
    this.applyTheme(preferences.themeId);
    this.companyTheme.setDisplayPreferences(preferences.showThumbnails, preferences.compactView);
  }

  applyTheme(themeId: number | null): void {
    // MAUI conserva la correspondencia de los catálogos: 1 = claro, 2 = oscuro.
    // Cualquier valor no reconocido mantiene el tema base oscuro de OmniStock.
    if (themeId === 1) {
      this.companyTheme.setAppearance('light');
      return;
    }
    this.companyTheme.setAppearance('dark');
  }
}
