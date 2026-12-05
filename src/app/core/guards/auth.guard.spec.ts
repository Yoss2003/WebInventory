import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { UserPreferencesService } from '../services/user-preferences';
import { CompanyPublicService } from '../services/companies';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';
import { AuthResponse } from '../models/auth.model';
import { authGuard } from './auth.guard';

describe('authGuard theme bootstrap', () => {
  const activeSession: AuthResponse = {
    id: 7,
    username: 'developer',
    email: 'dev@example.test',
    token: 'access-token',
    roleId: 1,
    companyId: 20
  };

  let auth: {
    getSession: ReturnType<typeof vi.fn>;
    restoreSession: ReturnType<typeof vi.fn>;
  };
  let preferences: {
    getCurrent: ReturnType<typeof vi.fn>;
    applyTheme: ReturnType<typeof vi.fn>;
  };
  let companies: {
    getActiveCompanies: ReturnType<typeof vi.fn>;
  };
  let theme: {
    apply: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(() => {
    auth = {
      getSession: vi.fn(() => null),
      restoreSession: vi.fn(() => of(activeSession))
    };
    preferences = {
      getCurrent: vi.fn(() => of({
        languageId: 1,
        themeId: 1,
        notificationId: null,
        showThumbnails: true,
        compactView: false,
        reduceMotion: false
      })),
      applyTheme: vi.fn()
    };
    companies = {
      getActiveCompanies: vi.fn(() => of([
        { id: 20, businessName: 'Empresa demo', primaryColorHex: '#234567' }
      ]))
    };
    theme = { apply: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: UserPreferencesService, useValue: preferences },
        { provide: CompanyPublicService, useValue: companies },
        { provide: CompanyThemeService, useValue: theme }
      ]
    });
    router = TestBed.inject(Router);
  });

  function runGuard() {
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
  }

  it('restores theme and company branding before allowing the protected route', async () => {
    const result = await firstValueFrom(runGuard() as ReturnType<typeof of>);

    expect(result).toBe(true);
    expect(auth.restoreSession).toHaveBeenCalledOnce();
    expect(preferences.getCurrent).toHaveBeenCalledOnce();
    expect(companies.getActiveCompanies).toHaveBeenCalledOnce();
    expect(theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('keeps the splash waiting until the active session preferences are read', () => {
    const pendingPreferences = new Subject<unknown>();
    preferences.getCurrent.mockReturnValue(pendingPreferences);

    let result: unknown;
    runGuard().subscribe(value => { result = value; });

    expect(result).toBeUndefined();

    pendingPreferences.next({
      languageId: 1,
      themeId: 1,
      notificationId: null,
      showThumbnails: true,
      compactView: false,
      reduceMotion: false
    });
    pendingPreferences.complete();

    expect(result).toBe(true);
    expect(theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('continues into the system using the dark default if preferences cannot be read', async () => {
    preferences.getCurrent.mockReturnValue(throwError(() => new Error('preferences unavailable')));

    const result = await firstValueFrom(runGuard() as ReturnType<typeof of>);

    expect(result).toBe(true);
    expect(preferences.applyTheme).toHaveBeenCalledWith(null);
    expect(theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('redirects to login and does not load personal settings without an active session', async () => {
    auth.restoreSession.mockReturnValue(of(null));

    const result = await firstValueFrom(runGuard() as ReturnType<typeof of>);

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');
    expect(preferences.getCurrent).not.toHaveBeenCalled();
    expect(companies.getActiveCompanies).not.toHaveBeenCalled();
  });
});
