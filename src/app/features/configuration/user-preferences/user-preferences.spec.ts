import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { AccessService } from '../../../core/services/access';
import { CompanyRegionalSettingsService } from '../../../core/services/company-regional-settings';
import {
  CompanySettings,
  CompanySettingsCatalogs,
  CompanySettingsService
} from '../../../core/services/company-settings';
import { UserPreferencesLoadResult, UserPreferencesService } from '../../../core/services/user-preferences';
import { ToastService } from '../../../shared/toast/toast.service';
import { UserPreferencesComponent } from './user-preferences';

describe('UserPreferencesComponent', () => {
  let fixture: ComponentFixture<UserPreferencesComponent>;
  let loadResult$: Subject<UserPreferencesLoadResult>;
  let companySettings$: Subject<CompanySettings>;
  let companyCatalogs$: Subject<CompanySettingsCatalogs>;
  let accessMe: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    loadResult$ = new Subject<UserPreferencesLoadResult>();
    companySettings$ = new Subject<CompanySettings>();
    companyCatalogs$ = new Subject<CompanySettingsCatalogs>();
    accessMe = vi.fn(() => of({ isAdministrator: false, permissions: [] }));

    await TestBed.configureTestingModule({
      imports: [UserPreferencesComponent],
      providers: [
        {
          provide: UserPreferencesService,
          useValue: {
            load: vi.fn(() => loadResult$.asObservable()),
            applyTheme: vi.fn(),
            save: vi.fn(() => of(undefined))
          }
        },
        {
          provide: CompanySettingsService,
          useValue: {
            get: vi.fn(() => companySettings$.asObservable()),
            loadCatalogs: vi.fn(() => companyCatalogs$.asObservable())
          }
        },
        { provide: CompanyRegionalSettingsService, useValue: { load: vi.fn(() => of(null)) } },
        { provide: AccessService, useValue: { me: accessMe } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(UserPreferencesComponent);
  });

  it('leaves the personal loading state when its request completes in zoneless mode', async () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.loading-state')).not.toBeNull();

    loadResult$.next({
      preferences: {
        languageId: 1,
        themeId: 2,
        notificationId: null,
        showThumbnails: true,
        compactView: false
      },
      languages: [],
      themes: [],
      notifications: []
    });
    loadResult$.complete();

    await fixture.whenStable();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.loading-state')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Preferencias personales');
  });

  it('leaves the company loading state when settings and catalogs complete', async () => {
    accessMe.mockReturnValue(of({ isAdministrator: true, permissions: [] }));
    fixture.detectChanges();

    expect(fixture.componentInstance.companyLoading()).toBe(true);

    companySettings$.next({
      companyId: 7,
      dateFormatId: null,
      timeZoneId: null,
      applyLateFee: false,
      lateFeePercentage: null,
      graceDays: 0,
      smtpEmail: null,
      hasSmtpPassword: false,
      smtpApproverEmail: null,
      qrBilletera: null,
      configurationSource: 'CompanySettings',
      legacyProfileCount: 0,
      requiresLegacyReview: false
    });
    companySettings$.complete();
    companyCatalogs$.next({ dateFormats: [], timeZones: [] });
    companyCatalogs$.complete();

    await fixture.whenStable();

    expect(fixture.componentInstance.companyLoading()).toBe(false);
    expect(fixture.componentInstance.companySettings?.companyId).toBe(7);
    expect(fixture.nativeElement.textContent).toContain('Configuración empresarial');
  });
});
