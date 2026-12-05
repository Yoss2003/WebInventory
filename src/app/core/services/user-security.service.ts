import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface TwoFactorStatus {
  isTwoFactorEnabled: boolean;
}

export interface TwoFactorSetup {
  secret: string;
  qrUri: string;
}

@Injectable({ providedIn: 'root' })
export class UserSecurityService {
  private readonly http = inject(HttpClient);
  private readonly usersUrl = `${API_URL}/Users`;

  getTwoFactorStatus(userId: number): Observable<TwoFactorStatus> {
    return this.http.get<TwoFactorStatus>(`${this.usersUrl}/${userId}/2fa`, {
      headers: { 'Cache-Control': 'no-store' }
    });
  }

  generateTwoFactor(userId: number, password: string): Observable<TwoFactorSetup> {
    return this.http.post<TwoFactorSetup>(
      `${this.usersUrl}/${userId}/generate-2fa`,
      { password },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  enableTwoFactor(userId: number, code: string): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${this.usersUrl}/${userId}/enable-2fa`,
      { code },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  disableTwoFactor(
    userId: number,
    password: string,
    code: string
  ): Observable<{ mensaje: string }> {
    return this.http.post<{ mensaje: string }>(
      `${this.usersUrl}/${userId}/disable-2fa`,
      { password, code },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
