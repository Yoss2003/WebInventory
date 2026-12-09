import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PasswordRecoveryComponent } from './password-recovery';
import { AuthService } from '../../core/services/auth.service';
import { CompanyPublicService } from '../../core/services/companies';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';
import { ToastService } from '../../shared/toast/toast.service';

describe('Password recovery companies', () => {
  it('can retry a failed company load and rejects an unavailable company', async () => {
    let fail = true;
    const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
    const requestPasswordRecovery = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PasswordRecoveryComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => null } } }
        },
        {
          provide: AuthService,
          useValue: {
            getLastSelectedCompanyId: () => null,
            requestPasswordRecovery
          }
        },
        {
          provide: CompanyPublicService,
          useValue: {
            getActiveCompanies: () => fail
              ? throwError(() => new Error('offline'))
              : of([{ id: 7, businessName: 'Central' }]),
            publicLogoUrl: () => null
          }
        },
        {
          provide: CompanyThemeService,
          useValue: { apply: vi.fn() }
        },
        { provide: ToastService, useValue: toast }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(PasswordRecoveryComponent);
    fixture.detectChanges();
    const page = fixture.componentInstance;
    expect(toast.error).toHaveBeenCalled();

    fail = false;
    page.loadCompanies();
    expect(page.companyId).toBe(7);

    page.companyId = 99;
    page.username = 'user';
    page.submit();

    expect(toast.warning).toHaveBeenCalledWith(
      'Selecciona tu empresa e indica tu usuario o correo.'
    );
    expect(requestPasswordRecovery).not.toHaveBeenCalled();
  });

  it('loads company color and uses the same fixed brand icon as login with a valid recovery token', async () => {
    const applyTheme = vi.fn();
    const branding = {
      businessName: 'Empresa Roja',
      logoUrl: '/api/company-logos/7?v=123',
      primaryColorHex: '#C62828'
    };
    const getBranding = vi.fn(() => of(branding));

    await TestBed.configureTestingModule({
      imports: [PasswordRecoveryComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: { get: (key: string) => key === 'token' ? 'valid-recovery-token' : null }
            }
          }
        },
        {
          provide: AuthService,
          useValue: { getPasswordRecoveryBranding: getBranding }
        },
        {
          provide: CompanyPublicService,
          useValue: { publicLogoUrl: (path: string | null | undefined) => path ? apiLogo : null }
        },
        {
          provide: CompanyThemeService,
          useValue: { reset: vi.fn(), apply: applyTheme }
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
        }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(PasswordRecoveryComponent);
    fixture.detectChanges();

    const page = fixture.componentInstance;
    expect(getBranding).toHaveBeenCalledWith('valid-recovery-token');
    expect(page.selectedCompanyAccent).toBe('#C62828');
    expect(applyTheme).toHaveBeenCalledWith('#C62828');
    expect(fixture.nativeElement.textContent).toContain('Empresa Roja');
    expect(fixture.nativeElement.querySelector('.recovery-brand-mark mat-icon')?.textContent?.trim()).toBe('inventory_2');
    expect(fixture.nativeElement.querySelector('.recovery-side-copy .eyebrow')?.textContent?.trim()).toBe('OMNISTOCK');
  });
});
