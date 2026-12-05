import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { catchError, forkJoin, map, of, switchMap, tap, timeout } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { UserPreferencesService } from '../services/user-preferences';
import { CompanyPublicService } from '../services/companies';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';

const THEME_BOOTSTRAP_TIMEOUT_MS = 4000;

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const userPreferences = inject(UserPreferencesService);
  const companiesApi = inject(CompanyPublicService);
  const companyTheme = inject(CompanyThemeService);

  const currentSession = authService.getSession();
  const session$ = currentSession
    ? of(currentSession)
    : authService.restoreSession();

  return session$.pipe(
    switchMap(session => {
      if (!session) return of(router.createUrlTree(['/login']));

      // El splash está en index.html y se muestra antes de crear el layout.
      // Recuperamos tema y marca mientras el guard mantiene pendiente la primera navegación.
      const preferences$ = userPreferences.getCurrent().pipe(
        timeout({ first: THEME_BOOTSTRAP_TIMEOUT_MS }),
        catchError(() => {
          userPreferences.applyTheme(null);
          return of(null);
        })
      );
      const companyBrand$ = companiesApi.getActiveCompanies().pipe(
        timeout({ first: THEME_BOOTSTRAP_TIMEOUT_MS }),
        catchError(() => of([]))
      );

      return forkJoin({
        preferences: preferences$,
        companies: companyBrand$
      }).pipe(
        tap(({ companies }) => {
          const company = companies.find(item =>
            Number(item.id) === Number(session.companyId));
          companyTheme.apply(company?.primaryColorHex);
        }),
        map(() => true)
      );
    }),
    catchError(() => of(router.createUrlTree(['/login'])))
  );
};
