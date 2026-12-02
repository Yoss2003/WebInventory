import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, shareReplay, tap } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface AccessSnapshot {
  userId: number;
  companyId: number;
  roleId: number;
  isDeveloper: boolean;
  isAdministrator: boolean;
  permissions: string[];
  masterInventoryId: number | null;
}

@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/Access/me`;
  private cachedSnapshot: AccessSnapshot | null = null;
  private inFlight$: Observable<AccessSnapshot> | null = null;

  me(force = false): Observable<AccessSnapshot> {
    if (force) {
      this.clearCache();
    }
    if (this.cachedSnapshot) {
      return of(this.cachedSnapshot);
    }
    if (!this.inFlight$) {
      this.inFlight$ = this.http.get<AccessSnapshot>(this.url).pipe(
        tap({
          next: snapshot => {
            this.cachedSnapshot = snapshot;
            this.inFlight$ = null;
          },
          error: () => {
            this.inFlight$ = null;
          }
        }),
        shareReplay(1)
      );
    }
    return this.inFlight$;
  }

  clearCache(): void {
    this.cachedSnapshot = null;
    this.inFlight$ = null;
  }
}