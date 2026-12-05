import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { firstValueFrom, Observable, of, Subject, throwError } from 'rxjs';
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

  function createMocks() {
    return {
      auth: {
        getSession: vi.fn(),
        restoreSession: vi.fn()
      },
      preferences: {
        getCurrent: vi.fn(),
        applyTheme: vi.fn()
      },
      companies: {
        getActiveCompanies: vi.fn()
      },
      theme: {
        apply: vi.fn()
      }
    };
  }

  let mocks: ReturnType<typeof createMocks>;
  let router: Router;

  beforeEach(() => {
    mocks = createMocks();
    mocks.auth.getSession.mockReturnValue(null);
    mocks.auth.restoreSession.mockReturnValue(of(activeSession));
    mocks.preferences.getCurrent.mockReturnValue(of({
      languageId: 1,
      themeId: 1,
      notificationId: null,
      showThumbnails: true,
      compactView: false,
      reduceMotion: false
    }));
    mocks.companies.getActiveCompanies.mockReturnValue(of([
      { id: 20, businessName: 'Empresa demo', primaryColorHex: '#234567' }
    ]));

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mocks.auth },
        { provide: UserPreferencesService, useValue: mocks.preferences },
        { provide: CompanyPublicService, useValue: mocks.companies },
        { provide: CompanyThemeService, useValue: mocks.theme }
      ]
    });
    router = TestBed.inject(Router);
  });

  function runGuard(): Observable<boolean | UrlTree> {
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    ) as Observable<boolean | UrlTree>;
  }

  it('restores theme and company branding before allowing the protected route', async () => {
    const result = await firstValueFrom(runGuard());

    expect(result).toBe(true);
    expect(mocks.auth.restoreSession).toHaveBeenCalledOnce();
    expect(mocks.preferences.getCurrent).toHaveBeenCalledOnce();
    expect(mocks.companies.getActiveCompanies).toHaveBeenCalledOnce();
    expect(mocks.theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('keeps the splash waiting until the active session preferences are read', () => {
    const pendingPreferences = new Subject<unknown>();
    mocks.preferences.getCurrent.mockReturnValue(pendingPreferences);

    let result: boolean | UrlTree | undefined;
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
    expect(mocks.theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('continues into the system using the dark default if preferences cannot be read', async () => {
    mocks.preferences.getCurrent.mockReturnValue(
      throwError(() => new Error('preferences unavailable'))
    );

    const result = await firstValueFrom(runGuard());

    expect(result).toBe(true);
    expect(mocks.preferences.applyTheme).toHaveBeenCalledWith(null);
    expect(mocks.theme.apply).toHaveBeenCalledWith('#234567');
  });

  it('redirects to login and does not load personal settings without an active session', async () => {
    mocks.auth.restoreSession.mockReturnValue(of(null));

    const result = await firstValueFrom(runGuard());

    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');
    expect(mocks.preferences.getCurrent).not.toHaveBeenCalled();
    expect(mocks.companies.getActiveCompanies).not.toHaveBeenCalled();
  });
});
