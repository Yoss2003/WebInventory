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

  const personalSettings: UserPreferencesLoadResult = {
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
  };

  const companySettings: CompanySettings = {
    companyId: 7,
    dateFormatId: null,
    timeZoneId: null,
    applyLateFee: false,
    lateFeePercentage: null,
    graceDays: 0,
    qrBilletera: null,
    configurationSource: 'CompanySettings',
    legacyProfileCount: 0,
    requiresLegacyReview: false
  };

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

  it('keeps the shared loader visible until personal settings finish loading', async () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.pageLoading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.preferences-loader')).not.toBeNull();

    loadResult$.next(personalSettings);
    loadResult$.complete();

    await fixture.whenStable();

    expect(fixture.componentInstance.pageLoading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.preferences-loader')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Preferencias personales');
  });

  it('waits for both personal and company settings before hiding the shared loader', async () => {
    accessMe.mockReturnValue(of({ isAdministrator: true, permissions: [] }));
    fixture.detectChanges();

    expect(fixture.componentInstance.pageLoading()).toBe(true);

    loadResult$.next(personalSettings);
    loadResult$.complete();

    // La carga personal terminó, pero la configuración empresarial continúa pendiente.
    expect(fixture.componentInstance.pageLoading()).toBe(true);

    companySettings$.next(companySettings);
    companySettings$.complete();
    companyCatalogs$.next({ dateFormats: [], timeZones: [] });
    companyCatalogs$.complete();

    await fixture.whenStable();

    expect(fixture.componentInstance.pageLoading()).toBe(false);
    expect(fixture.componentInstance.companySettings?.companyId).toBe(7);
    expect(fixture.nativeElement.querySelector('.preferences-loader')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Configuración empresarial');
  });

  it('generates a local QR preview from the configured wallet content', () => {
    const component = fixture.componentInstance;

    component.onQrBilleteraChange('https://example.com/pago?ref=omnistock');

    expect(component.qrPreviewDataUrl).toContain('data:image/svg+xml;charset=utf-8,');
    expect(component.qrPreviewError).toBe('');
    expect(decodeURIComponent(component.qrPreviewDataUrl)).toContain('<svg');
  });

  it('does not generate a QR preview for content beyond the supported limit', () => {
    const component = fixture.componentInstance;

    component.onQrBilleteraChange('x'.repeat(2049));

    expect(component.qrPreviewDataUrl).toBe('');
    expect(component.qrPreviewError).toContain('2048 caracteres');
  });
});
