import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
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
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [UiButtonDirective, UiControlDirective, CommonModule, ReactiveFormsModule, MatIconModule, RouterModule, CompanySelectorComponent],
  templateUrl: './login.html',
  styleUrl: './login.scss'
})
export class Login implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly companiesService = inject(CompanyPublicService);
  private readonly companyTheme = inject(CompanyThemeService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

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
  initialPasswordToken = '';
  changingInitialPassword = false;
  initialPasswordError = '';
  initialPasswordDone = false;
  get canCompleteInitialPassword(): boolean {
    const form = this.initialPasswordForm;
    return !!this.initialPasswordToken && !this.changingInitialPassword &&
      form.valid && form.get('newPassword')?.value === form.get('confirmPassword')?.value;
  }
  completeInitialPassword(): void {
    if (!this.canCompleteInitialPassword) return;
    this.changingInitialPassword = true;
    this.initialPasswordError = '';
    const newPassword = String(this.initialPasswordForm.get('newPassword')?.value || '');
    const token = this.initialPasswordToken;
    this.authService.completeInitialPassword(token, newPassword).subscribe({
      next: () => {
        this.changingInitialPassword = false;
        this.initialPasswordToken = '';
        this.initialPasswordForm.reset();
        this.loginForm.get('password')?.reset('');
        this.initialPasswordDone = true;
        this.loginError = '';
        this.toast.success('Contraseña actualizada. Ingresa con tu nueva clave.');
        this.cdr.markForCheck();
      },
      error: err => {
        this.changingInitialPassword = false;
        this.initialPasswordError = String(err?.error?.error ||
          'No se pudo actualizar la contraseña. El enlace puede haber expirado; vuelve a iniciar sesión con la clave temporal.');
        this.cdr.markForCheck();
      }
    });
  }
  cancelInitialPassword(): void {
    if (this.changingInitialPassword) return;
    this.initialPasswordToken = '';
    this.initialPasswordForm.reset();
    this.initialPasswordError = '';
    this.cdr.markForCheck();
  }

  companies: CompanyPublic[] = [];
  loadingCompanies = false;
  submitting = false;
  companiesError = '';
  loginError = '';
  requiresTwoFactor = false;
  showPassword = false;
  rememberMe = false;
  logoFailed = false;

  ngOnInit(): void {
    this.rememberMe = this.authService.getRememberMePreference();
    this.companyTheme.reset();
    this.loadCompanies();
    void this.restoreRememberedCredentials();
  }

  private async restoreRememberedCredentials(): Promise<void> {
    if (!this.rememberMe || typeof navigator === 'undefined' || !navigator.credentials) return;
    const credentials = navigator.credentials as unknown as {
      get(options: { password: true; mediation: 'optional' }): Promise<unknown>;
    };
    try {
      const result = await credentials.get({ password: true, mediation: 'optional' }) as
        { type?: string; id?: string; password?: string } | null;
      if (!result || result.type !== 'password' || !result.id || typeof result.password !== 'string') return;
      // No reemplazar lo que el usuario ya escribió ni un autofill del gestor del navegador.
      if (this.loginForm.get('username')?.value || this.loginForm.get('password')?.value) return;
      this.loginForm.patchValue({ username: result.id, password: result.password });
      this.cdr.markForCheck();
    } catch {
      // Los navegadores sin PasswordCredential continúan usando su gestor nativo y autocomplete.
    }
  }

  onRememberMeChange(checked: boolean): void {
    this.rememberMe = checked;
    this.authService.setRememberMePreference(checked);
    if (checked) void this.restoreRememberedCredentials();
  }

  private rememberBrowserCredential(username: string, password: string): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.credentials) return;
    const PasswordCredential = (window as unknown as {
      PasswordCredential?: new(data: { id: string; password: string }) => unknown;
    }).PasswordCredential;
    const credentials = navigator.credentials as unknown as {
      store?: (credential: unknown) => Promise<unknown>;
      preventSilentAccess?: () => Promise<void>;
    };
    if (this.rememberMe && PasswordCredential && credentials.store) {
      try {
        const credential = new PasswordCredential({ id: username, password });
        void credentials.store(credential).catch(() => undefined);
      } catch { /* El guardado depende de que el navegador admita credenciales de contraseña. */ }
    } else if (!this.rememberMe && credentials.preventSilentAccess) {
      void credentials.preventSilentAccess().catch(() => undefined);
    }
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
    this.companiesError = '';
    this.loginError = '';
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
        this.loadingCompanies = false;
        this.companiesError = '';
        if (!companies.length) this.toast.warning('No hay empresas activas disponibles para iniciar sesión.', 'Empresas no disponibles');
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCompanies = false;
        if (!this.companies.length) {
          this.loginForm.patchValue({ companyId: null });
          this.onCompanyChange();
        }
        this.companiesError = '';
        this.toast.error('No se pudieron cargar las empresas. Comprueba la conexión con la API y vuelve a intentar.', 'Error al consultar empresas');
        this.cdr.markForCheck();
      }
    });
  }

  onCompanyChange(): void {
    this.companyTheme.apply(this.selectedCompany?.primaryColorHex);
    this.logoFailed = false;
    this.loginError = '';
    this.requiresTwoFactor = false;
    this.loginForm.get('twoFactorCode')?.setValue('');
    this.loginForm.get('twoFactorCode')?.clearValidators();
    this.loginForm.get('twoFactorCode')?.updateValueAndValidity();
  }

  onSubmit(): void {
    if (this.submitting || this.loadingCompanies) return;
    this.loginError = '';
    const id = Number(this.loginForm.get('companyId')?.value);
    if (this.loginForm.invalid || !this.companies.some(c => c.id === id)) {
      this.loginForm.markAllAsTouched();
      this.loginError = 'Selecciona una empresa activa y completa los campos obligatorios.';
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
      this.loginError = 'Ingresa un nombre de usuario válido.';
      return;
    }

    this.submitting = true;
    this.cdr.markForCheck();
    this.authService.login(payload).subscribe({
      next: result => {
        if ('requirePasswordChange' in result && result.requirePasswordChange) {
          this.submitting = false;
          this.initialPasswordDone = false;
          this.initialPasswordToken = result.passwordResetToken || '';
          this.initialPasswordError = this.initialPasswordToken
            ? '' : 'El servidor no devolvió un desafío de seguridad válido. Reinicia sesión.';
          this.loginForm.get('password')?.reset('');
          this.initialPasswordForm.reset();
          this.loginError = '';
          this.cdr.markForCheck();
          return;
        }
        if ('token' in result && result.token) {
          // El gestor seguro del navegador conserva la contraseña; no se guarda en localStorage.
          this.rememberBrowserCredential(payload.username, payload.password || '');
          // Mantener el botón bloqueado mientras Angular cambia de página.
          void this.router.navigate(['/dashboard/articulos']).then(navigated => {
            if (!navigated) {
              this.submitting = false;
              this.loginError = 'No fue posible abrir el panel. Vuelve a intentar.';
              this.cdr.markForCheck();
            }
          }).catch(() => {
            this.submitting = false;
            this.loginError = 'No fue posible abrir el panel. Vuelve a intentar.';
            this.cdr.markForCheck();
          });
          this.cdr.markForCheck();
          return;
        }
        this.submitting = false;
        this.loginError = 'No se recibió una sesión válida del servidor.';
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
            this.loginError = 'Introduce el código de 6 dígitos de tu autenticador.';
            this.cdr.markForCheck();
            return;
          }
          if (error.error?.accountPending) {
            this.authService.clearSession();
            this.loginError = 'La cuenta está inactiva o pendiente de aprobación.';
            this.cdr.markForCheck();
            return;
          }
          this.loginError = error.status === 0
            ? 'No hay conexión con la API. Revisa que esté encendida y disponible.'
            : 'No fue posible iniciar sesión. Comprueba la empresa y tus credenciales.';
        } else {
          this.loginError = error.message || 'No se pudo iniciar sesión.';
        }
        this.cdr.markForCheck();
        this.toast.error(this.loginError);
      }
    });
  }
}
