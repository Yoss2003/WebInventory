import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { AccessService } from '../../../core/services/access';
import { AuthService } from '../../../core/services/auth.service';
import { UserSecurityService } from '../../../core/services/user-security.service';
import { CompanyRegionalSettingsService } from '../../../core/services/company-regional-settings';
import {
  CompanySettings,
  CompanySettingsCatalogs,
  CompanySettingsService
} from '../../../core/services/company-settings';
import { UserPreferencesLoadResult, UserPreferencesService } from '../../../core/services/user-preferences';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';
import { UserPreferencesComponent } from './user-preferences';

describe('UserPreferencesComponent', () => {
  let fixture: ComponentFixture<UserPreferencesComponent>;
  let loadResult$: Subject<UserPreferencesLoadResult>;
  let companySettings$: Subject<CompanySettings>;
  let companyCatalogs$: Subject<CompanySettingsCatalogs>;
  let accessMe: ReturnType<typeof vi.fn>;
  let securityApi: {
    getTwoFactorStatus: ReturnType<typeof vi.fn>;
    generateTwoFactor: ReturnType<typeof vi.fn>;
    enableTwoFactor: ReturnType<typeof vi.fn>;
    disableTwoFactor: ReturnType<typeof vi.fn>;
  };

  const personalSettings: UserPreferencesLoadResult = {
    preferences: {
      languageId: 1,
      themeId: 2,
      notificationId: null,
      showThumbnails: true,
      compactView: false,
      reduceMotion: false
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
    securityApi = {
      getTwoFactorStatus: vi.fn(() => of({ isTwoFactorEnabled: false })),
      generateTwoFactor: vi.fn(() => of({
        secret: 'JBSWY3DPEHPK3PXP',
        qrUri: 'otpauth://totp/OmniStock:test?secret=JBSWY3DPEHPK3PXP'
      })),
      enableTwoFactor: vi.fn(() => of({ mensaje: 'Activado' })),
      disableTwoFactor: vi.fn(() => of({ mensaje: 'Desactivado' }))
    };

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
        { provide: AuthService, useValue: { getSession: () => ({ id: 42 }) } },
        { provide: UserSecurityService, useValue: securityApi },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        { provide: ModalStandardService, useValue: { open: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(UserPreferencesComponent);
  });

  it('formats SUNAT invoice correlatives with eight digits', () => {
    const component = fixture.componentInstance;

    expect(component.formatSunatDocumentNumber(1)).toBe('00000001');
    expect(component.formatSunatDocumentNumber(3)).toBe('00000003');
    expect(component.formatSunatDocumentNumber(12345678)).toBe('12345678');
  });

  it('uses the current account and reauthentication data for two-factor management', () => {
    const component = fixture.componentInstance;

    component.securityPassword = 'CurrentPassword123!';
    component.generateTwoFactor();

    expect(securityApi.generateTwoFactor).toHaveBeenCalledWith(42, 'CurrentPassword123!');
    expect(component.twoFactorSetup?.secret).toBe('JBSWY3DPEHPK3PXP');
    expect(component.twoFactorSetup?.qrDataUrl).toContain('data:image/svg+xml;charset=utf-8,');

    component.onActivationCodeChange('12a3456');
    expect(component.activationCode).toBe('123456');
    component.enableTwoFactor();
    expect(securityApi.enableTwoFactor).toHaveBeenCalledWith(42, '123456');
    expect(component.twoFactorEnabled).toBe(true);

    component.disablePassword = 'CurrentPassword123!';
    component.onDisableCodeChange('654321');
    component.disableTwoFactor();
    expect(securityApi.disableTwoFactor).toHaveBeenCalledWith(42, 'CurrentPassword123!', '654321');
    expect(component.twoFactorEnabled).toBe(false);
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
    expect(fixture.nativeElement.querySelector('.preferences-personal-grid')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.display-preferences-grid')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.company-settings-grid')).toBeNull();
    expect(fixture.nativeElement.querySelector('.company-settings-subsection--wide')).toBeNull();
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
