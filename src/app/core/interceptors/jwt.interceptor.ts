import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const path = req.url.toLowerCase();
  const isSessionEndpoint = path.includes('/api/users/login') ||
    path.includes('/api/users/refreshsession') ||
    path.includes('/api/users/logout');
  const request = req.clone({ withCredentials: true });

  if (isSessionEndpoint || path.includes('/api/companies/active')) return next(request);

  const token = auth.getToken();
  const authenticatedRequest = token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(authenticatedRequest).pipe(catchError((error: unknown) => {
    if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !token) {
      return throwError(() => error);
    }

    return auth.refreshSession(true).pipe(
      switchMap(session => {
        if (!session?.token) {
          auth.clearSession();
          if (!router.url.startsWith('/login')) {
            void router.navigate(['/login'], { queryParams: { session: 'expired' } });
          }
          return throwError(() => error);
        }
        return next(request.clone({
          setHeaders: { Authorization: `Bearer ${session.token}` }
        }));
      }),
      catchError(refreshError => {
        auth.clearSession();
        if (!router.url.startsWith('/login')) {
          void router.navigate(['/login'], { queryParams: { session: 'expired' } });
        }
        return throwError(() => refreshError);
      })
    );
  }));
};
