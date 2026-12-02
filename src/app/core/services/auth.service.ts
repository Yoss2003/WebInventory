import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { LoginRequest, AuthResponse } from '../models/auth.model';
import { Observable, catchError, finalize, of, shareReplay, tap } from 'rxjs';
import { API_URL } from '../config/api.config';
import { Router } from '@angular/router';
import { ApiCacheService } from './api-cache.service';

export interface PasswordRecoveryBranding {
  businessName: string;
  logoUrl?: string | null;
  primaryColorHex?: string | null;
}

export type LoginApiResult = AuthResponse | {
  requirePasswordChange: true;
  passwordResetToken: string;
  expiresInMinutes: number;
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly cache = inject(ApiCacheService);
  private readonly router = inject(Router);
  private readonly apiUrl = `${API_URL}/Users`;
  private readonly inactivityLimitMs = 5 * 60 * 1000;
  private idleTimer: number | null = null;
  private lastActivityAt = 0;
  private lastHeartbeatAt = 0;
  private readonly recordUserActivity = (): void => {
    if (!this.session || !isPlatformBrowser(this.platformId)) return;
    this.lastActivityAt = Date.now();
    this.resetInactivityTimer();
    this.sendActivityHeartbeat();
  };
  private readonly companyPreference = 'inventory-last-company-id';
  private readonly rememberMePreference = 'inventory-remember-me';
  private accessToken: string | null = null;
  private session: AuthResponse | null = null;
  private refreshInFlight: Observable<AuthResponse | null> | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('token');
      localStorage.removeItem('userSession');
      const activityEvents: Array<keyof DocumentEventMap> = [
        'pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'
      ];
      for (const eventName of activityEvents) {
        document.addEventListener(eventName, this.recordUserActivity, { passive: true });
      }
    }
  }

  login(credentials: LoginRequest): Observable<LoginApiResult> {
    return this.http.post<LoginApiResult>(`${this.apiUrl}/Login`, credentials, {
      withCredentials: true,
      headers: new HttpHeaders({ 'X-OmniStock-Request': '1' })
    }).pipe(tap(result => {
      if (!('token' in result) || !result.token) return;
      if (Number(result.companyId) !== Number(credentials.companyId)) {
        throw new Error('La empresa de la sesión no coincide con la seleccionada. Acceso rechazado.');
      }
      this.setSession(result);
      if (isPlatformBrowser(this.platformId)) {
        localStorage.setItem(this.companyPreference, String(credentials.companyId));
        localStorage.setItem(this.rememberMePreference, String(credentials.rememberMe === true));
      }
    }));
  }

  private setSession(response: AuthResponse): void {
    this.session = { ...response };
    this.accessToken = response.token;
    this.cache.clearAll();
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('token');
      localStorage.removeItem('userSession');
      this.startActivityMonitoring();
    }
  }

  private startActivityMonitoring(): void {
    if (!isPlatformBrowser(this.platformId) || !this.session) return;
    this.stopActivityMonitoring();
    this.lastActivityAt = Date.now();
    this.lastHeartbeatAt = Date.now();
    this.resetInactivityTimer();
  }

  private resetInactivityTimer(): void {
    if (!isPlatformBrowser(this.platformId) || !this.session) return;
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    const remaining = Math.max(0, this.inactivityLimitMs - (Date.now() - this.lastActivityAt));
    this.idleTimer = window.setTimeout(() => {
      const elapsed = Date.now() - this.lastActivityAt;
      if (elapsed < this.inactivityLimitMs) {
        this.resetInactivityTimer();
        return;
      }
      this.logout();
      if (!this.router.url.startsWith('/login')) {
        void this.router.navigate(['/login'], { queryParams: { session: 'inactivity' } });
      }
    }, remaining);
  }

  private sendActivityHeartbeat(): void {
    if (!this.session) return;
    const now = Date.now();
    if (now - this.lastHeartbeatAt < 10_000) return;
    this.lastHeartbeatAt = now;
    this.http.post<void>(`${this.apiUrl}/KeepAlive`, {}, {
      withCredentials: true,
      headers: new HttpHeaders({
        'X-OmniStock-Request': '1',
        'Cache-Control': 'no-store'
      })
    }).subscribe({
      error: () => {
        if (this.session) this.lastHeartbeatAt = 0;
      }
    });
  }

  private stopActivityMonitoring(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    this.idleTimer = null;
    this.lastHeartbeatAt = 0;
  }

  restoreSession(): Observable<AuthResponse | null> {
    return this.refreshSession(false);
  }

  refreshSession(force = false): Observable<AuthResponse | null> {
    if (!force && this.accessToken && this.session) return of(this.session);
    if (this.refreshInFlight) return this.refreshInFlight;

    const request = this.http.post<AuthResponse>(`${this.apiUrl}/RefreshSession`, {}, {
      withCredentials: true,
      headers: new HttpHeaders({
        'X-OmniStock-Request': '1',
        'Cache-Control': 'no-store'
      })
    }).pipe(
      tap(response => this.setSession(response)),
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => { this.refreshInFlight = null; }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    this.refreshInFlight = request;
    return request;
  }

  getSession(): AuthResponse | null { return this.session ? { ...this.session } : null; }
  getCacheScope(): string {
    return this.session
      ? 'company:' + this.session.companyId + '|user:' + this.session.id
      : 'anonymous';
  }

  requestPasswordRecovery(companyId: number, usernameOrEmail: string) {
    return this.http.post<{ message: string }>(
      `${API_URL}/password-recovery/request`, { companyId, usernameOrEmail });
  }

  getPasswordRecoveryBranding(token: string): Observable<PasswordRecoveryBranding> {
    return this.http.post<PasswordRecoveryBranding>(
      `${API_URL}/password-recovery/branding`, { token });
  }

  completeInitialPassword(token: string, newPassword: string) {
    return this.http.post<{ message: string }>(
      `${API_URL}/password-recovery/complete`, { token, newPassword });
  }

  setRememberMePreference(remember: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try { localStorage.setItem(this.rememberMePreference, String(remember)); }
    catch { /* La sesión sigue funcionando aunque el navegador restrinja el almacenamiento. */ }
  }

  getRememberMePreference(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try { return localStorage.getItem(this.rememberMePreference) === 'true'; }
    catch { return false; }
  }

  getLastSelectedCompanyId(): number | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    const value = Number(localStorage.getItem(this.companyPreference));
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  getToken(): string | null { return this.accessToken; }

  clearSession(): void {
    this.stopActivityMonitoring();
    this.accessToken = null;
    this.session = null;
    this.cache.clearAll();
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem('token');
      localStorage.removeItem('userSession');
    }
  }

  logout(): void {
    const request = this.http.post<void>(`${this.apiUrl}/Logout`, {}, {
      withCredentials: true,
      headers: new HttpHeaders({
        'X-OmniStock-Request': '1',
        'Cache-Control': 'no-store'
      })
    });
    this.clearSession();
    request.subscribe({ error: () => undefined });
  }
}
