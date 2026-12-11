import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, tap } from 'rxjs';
import { CompanyPublic } from '../models/company-public.model';
import { API_ORIGIN } from '../config/api.config';

@Injectable({ providedIn: 'root' })
export class CompanyPublicService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly apiBaseUrl = `${API_ORIGIN}`;
  private readonly cacheKey = 'omni-stock-active-companies-v1';
  private readonly cacheLifetimeMs = 5 * 60 * 1000;

  /** Reutiliza temporalmente el catálogo público y permite forzar su actualización desde la vista. */
  getActiveCompanies(forceRefresh = false): Observable<CompanyPublic[]> {
    if (!forceRefresh) {
      const cached = this.readCachedCompanies();
      if (cached) return of(cached);
    }
    return this.http.get<CompanyPublic[]>(`${this.apiBaseUrl}/api/Companies/Active`).pipe(
      map(companies => this.normalizeCompanies(companies)),
      tap(companies => this.writeCachedCompanies(companies))
    );
  }

  private normalizeCompanies(companies: CompanyPublic[] | null | undefined): CompanyPublic[] {
    return (Array.isArray(companies) ? companies : [])
      .filter(company => Number.isInteger(Number(company.id)) && Number(company.id) > 0 && !!company.businessName?.trim())
      .map(company => ({ ...company, id: Number(company.id) }))
      .sort((a, b) => a.businessName.localeCompare(b.businessName, 'es'));
  }

  private readCachedCompanies(): CompanyPublic[] | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const raw = sessionStorage.getItem(this.cacheKey);
      if (!raw) return null;
      const cached = JSON.parse(raw) as { savedAt?: number; companies?: CompanyPublic[] };
      if (!Number.isFinite(cached.savedAt) || Date.now() - Number(cached.savedAt) > this.cacheLifetimeMs ||
          !Array.isArray(cached.companies) || !cached.companies.length) {
        sessionStorage.removeItem(this.cacheKey);
        return null;
      }
      const companies = this.normalizeCompanies(cached.companies);
      return companies.length ? companies : null;
    } catch {
      return null;
    }
  }

  private writeCachedCompanies(companies: CompanyPublic[]): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (!companies.length) {
        sessionStorage.removeItem(this.cacheKey);
        return;
      }
      sessionStorage.setItem(this.cacheKey, JSON.stringify({ savedAt: Date.now(), companies }));
    } catch {
      // El selector sigue funcionando aunque el navegador bloquee sessionStorage.
    }
  }

  /** Admite logos absolutos o rutas servidas por la API. */
  publicLogoUrl(path: string | null | undefined): string | null {
    const value = (path ?? '').trim();
    if (!value) return null;
    const filename = value.split(/[?#]/, 1)[0].split('/').pop()?.toLowerCase();
    if (filename === 'dotnet_bot.png') return null;
    if (/^https?:\/\//i.test(value)) return value;
    if (/^\/{1}(?!\/)/.test(value)) return `${this.apiBaseUrl}${value}`;
    if (/^[a-z0-9][a-z0-9/_\-.]*$/i.test(value) && !value.includes('..')) {
      return `${this.apiBaseUrl}/${value}`;
    }
    return null;
  }
}
