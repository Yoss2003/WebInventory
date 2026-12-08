import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { animate, state, style, transition, trigger } from '@angular/animations';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CompanySelectorComponent } from '../../../shared/company-selector/company-selector';
import { ToastService } from '../../../shared/toast/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyPublicService } from '../../../core/services/companies';
import { CompanyThemeService } from '../../../shared/ui/services/company-theme.service';
import { CompanyPublic } from '../../../core/models/company-public.model';
import { LoginRequest } from '../../../core/models/auth.model';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { MatDialog } from '@angular/material/dialog';
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [UiButtonDirective, UiControlDirective, CommonModule, ReactiveFormsModule, MatIconModule, RouterModule, CompanySelectorComponent],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  animations: [
    trigger('authPanelSize', [
      state('credentials', style({ height: '*' })),
      state('verification', style({ height: '*' })),
      state('password', style({ height: '*' })),
      transition('* <=> *', animate('320ms cubic-bezier(0.2, 0, 0, 1)'))
    ]),
    trigger('authStep', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(10px)' }),
        animate('240ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])
  ]
})
export class Login implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly companiesService = inject(CompanyPublicService);
  private readonly companyTheme = inject(CompanyThemeService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly dialog = inject(MatDialog); 

  initialPasswordToken = '';
  changingInitialPassword = false;
  companies: CompanyPublic[] = [];
  loadingCompanies = false;
  submitting = false;
  requiresTwoFactor = false;
  showPassword = false;
  rememberMe = false;
  logoFailed = false;

  readonly loginForm: FormGroup = this.fb.group({
    companyId: [null, Validators.required],
    username: ['', [Validators.required, Validators.maxLength(150)]],
    password: ['', Validators.required],
    twoFactorCode: ['']
  });

  readonly initialPasswordForm: FormGroup = this.fb.group({
    newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
    confirmPassword: ['', Validators.required]
  });

  get authPanelState(): 'credentials' | 'verification' | 'password' {
    return this.initialPasswordToken ? 'password' : this.requiresTwoFactor ? 'verification' : 'credentials';
  }

  get canCompleteInitialPassword(): boolean {
    const form = this.initialPasswordForm;
    return !!this.initialPasswordToken && !this.changingInitialPassword &&
      form.valid && form.get('newPassword')?.value === form.get('confirmPassword')?.value;
  }

  get initialPasswordsMismatch(): boolean {
    const next = String(this.initialPasswordForm.get('newPassword')?.value || '');
    const confirm = String(this.initialPasswordForm.get('confirmPassword')?.value || '');
    return confirm.length > 0 && next !== confirm;
  }

  completeInitialPassword(): void {
    if (!this.canCompleteInitialPassword) return;
    this.changingInitialPassword = true;
    const newPassword = String(this.initialPasswordForm.get('newPassword')?.value || '');
    const token = this.initialPasswordToken;
    this.authService.completeInitialPassword(token, newPassword).subscribe({
      next: () => {
        this.changingInitialPassword = false;
        this.initialPasswordToken = '';
        this.initialPasswordForm.reset();
        this.loginForm.get('password')?.reset('');
        this.toast.success('Contraseña actualizada. Ingresa con tu nueva clave.');
        this.cdr.markForCheck();
      },
      error: err => {
        this.changingInitialPassword = false;
        this.toast.error(String(err?.error?.error ||
          'No se pudo actualizar la contraseña. El enlace puede haber expirado; vuelve a iniciar sesión con la clave temporal.'));
        this.cdr.markForCheck();
      }
    });
  }

  cancelInitialPassword(): void {
    if (this.changingInitialPassword) return;
    this.initialPasswordToken = '';
    this.initialPasswordForm.reset();
    this.cdr.markForCheck();
  }

  ngOnInit(): void {
    this.dialog.closeAll();
    this.rememberMe = this.authService.getRememberMePreference();
    this.companyTheme.reset();
    this.loadCompanies();
  }

  cancelTwoFactor(): void {
    if (this.submitting) return;
    this.requiresTwoFactor = false;
    const control = this.loginForm.get('twoFactorCode');
    control?.reset('');
    control?.clearValidators();
    control?.updateValueAndValidity();
    this.cdr.markForCheck();
  }

  onRememberMeChange(checked: boolean): void {
    this.rememberMe = checked;
    this.authService.setRememberMePreference(checked);
  }

  get selectedCompany(): CompanyPublic | null {
    const id = Number(this.loginForm.get('companyId')?.value);
    return this.companies.find(company => Number(company.id) === id) ?? null;
  }

  get selectedCompanyLogo(): string | null {
    return this.logoFailed ? null : this.companiesService.publicLogoUrl(this.selectedCompany?.logoUrl);
  }

  get selectedCompanyAccent(): string {
    const value = this.selectedCompany?.primaryColorHex?.trim() ?? '';
    return /^#[0-9a-f]{6}$/i.test(value) ? value : '#a2d149';
  }

  get selectedCompanyContrast(): string {
    const hex=this.selectedCompanyAccent.slice(1);
    const channels=[0,2,4].map(offset=>parseInt(hex.slice(offset,offset+2),16)/255);
    const linear=channels.map(c=>c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4));
    return 0.2126*linear[0]+0.7152*linear[1]+0.0722*linear[2]>0.38?'#101a23':'#ffffff';
  }

  get selectedCompanyInitials(): string {
    const words = (this.selectedCompany?.businessName || 'Empresa').trim().split(/\s+/);
    return words.slice(0, 2).map(word => word[0]?.toUpperCase() || '').join('');
  }

  loadCompanies(forceRefresh = false): void {
    if (this.loadingCompanies || this.submitting) return;
    this.loadingCompanies = true;
    this.cdr.markForCheck();
    this.companiesService.getActiveCompanies(forceRefresh).subscribe({
      next: companies => {
        this.companies = companies;
        // Si el usuario acaba de refrescar, priorizar su selección actual si sigue activa.
        const selectedId = Number(this.loginForm.get('companyId')?.value);
        const previous = companies.find(company => company.id === selectedId);
        const last = this.authService.getLastSelectedCompanyId();
        const remembered = companies.find(company => company.id === last);
        const initialId = previous?.id ?? remembered?.id ?? (companies.length === 1 ? companies[0].id : null);
        this.loginForm.patchValue({ companyId: initialId });
        this.onCompanyChange();
        this.companyTheme.apply(this.selectedCompany?.primaryColorHex);
        this.loadingCompanies = false;
        if (!companies.length) this.toast.warning('No hay empresas activas disponibles para iniciar sesión.', 'Empresas no disponibles');
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCompanies = false;
        if (!this.companies.length) {
          this.loginForm.patchValue({ companyId: null });
          this.onCompanyChange();
        }
        this.toast.error('No se pudieron cargar las empresas. Comprueba la conexión con la API y vuelve a intentar.', 'Error al consultar empresas');
        this.cdr.markForCheck();
      }
    });
  }

  onCompanyChange(): void {
    const company = this.selectedCompany;
    this.companyTheme.apply(company?.primaryColorHex);
    this.logoFailed = false;
    this.requiresTwoFactor = false;
    this.loginForm.get('twoFactorCode')?.setValue('');
    this.loginForm.get('twoFactorCode')?.clearValidators();
    this.loginForm.get('twoFactorCode')?.updateValueAndValidity();
    this.cdr.markForCheck();
  }

  onSubmit(): void {
    if (this.submitting || this.loadingCompanies) return;
    const id = Number(this.loginForm.get('companyId')?.value);
    if (this.loginForm.invalid || !this.companies.some(c => c.id === id)) {
      this.loginForm.markAllAsTouched();
      this.toast.warning('Selecciona una empresa activa y completa los campos obligatorios.');
      return;
    }

    const raw = this.loginForm.getRawValue();
    const payload: LoginRequest = {
      username: String(raw.username).trim(),
      password: String(raw.password),
      companyId: id,
      twoFactorCode: this.requiresTwoFactor ? String(raw.twoFactorCode).trim() : undefined,
      rememberMe: this.rememberMe
    };
    if (!payload.username) {
      this.toast.warning('Ingresa un nombre de usuario válido.');
      return;
    }

    this.submitting = true;
    this.cdr.markForCheck();
    this.authService.login(payload).subscribe({
      next: result => {
        if ('requirePasswordChange' in result && result.requirePasswordChange) {
          this.submitting = false;
          this.initialPasswordToken = result.passwordResetToken || '';
          if (!this.initialPasswordToken) {
            this.toast.error('El servidor no devolvió un desafío de seguridad válido. Reinicia sesión.');
          }
          this.loginForm.get('password')?.reset('');
          this.initialPasswordForm.reset();
          this.cdr.markForCheck();
          return;
        }
        if ('token' in result && result.token) {
          void this.router.navigate(['/dashboard/articulos']).then(navigated => {
            if (!navigated) {
              this.submitting = false;
              this.toast.error('No fue posible abrir el panel. Vuelve a intentar.');
              this.cdr.markForCheck();
            }
          }).catch(() => {
            this.submitting = false;
            this.toast.error('No fue posible abrir el panel. Vuelve a intentar.');
            this.cdr.markForCheck();
          });
          this.cdr.markForCheck();
          return;
        }
        this.submitting = false;
        this.toast.error('No se recibió una sesión válida del servidor.');
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse | Error) => {
        this.submitting = false;
        if (error instanceof HttpErrorResponse) {
          if (error.status === 401 && error.error?.requires2FA) {
            this.requiresTwoFactor = true;
            const control = this.loginForm.get('twoFactorCode');
            control?.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
            control?.updateValueAndValidity();
            this.toast.info('Introduce el código de 6 dígitos de tu autenticador.', 'Verificación en dos pasos');
            this.cdr.markForCheck();
            return;
          }
          if (error.error?.accountPending) {
            this.authService.clearSession();
            this.toast.warning('La cuenta está inactiva o pendiente de aprobación.');
            this.cdr.markForCheck();
            return;
          }
          const message = error.status === 0
            ? 'No hay conexión con la API. Revisa que esté encendida y disponible.'
            : 'No fue posible iniciar sesión. Comprueba la empresa y tus credenciales.';
          this.toast.error(message);
        } else {
          this.toast.error(error.message || 'No se pudo iniciar sesión.');
        }
        this.cdr.markForCheck();
      }
    });
  }
}
