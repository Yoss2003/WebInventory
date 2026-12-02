import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { finalize, timeout } from 'rxjs';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../../shared/ui/components/ui-page-heading.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { LoadingIndicatorComponent } from '../../../shared/loading/loading-indicator';
import { ToastService } from '../../../shared/toast/toast.service';
import {
  UserPreferences,
  UserPreferencesService,
  UserPreferencesLoadResult
} from '../../../core/services/user-preferences';

@Component({
  selector: 'app-user-preferences',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    UiButtonDirective,
    UiPageHeadingComponent,
    UiSelectComponent,
    LoadingIndicatorComponent
  ],
  templateUrl: './user-preferences.html',
  styleUrl: './user-preferences.scss'
})
export class UserPreferencesComponent implements OnInit, OnDestroy {
  private readonly api = inject(UserPreferencesService);
  private readonly toast = inject(ToastService);

  loading = true;
  saving = false;
  error = '';
  preferences: UserPreferences = this.defaultPreferences();
  private originalSnapshot = '';
  private originalThemeId: number | null = null;

  languageOptions: UiSelectOption[] = [];
  themeOptions: UiSelectOption[] = [];
  notificationOptions: UiSelectOption[] = [];
  dateFormatOptions: UiSelectOption[] = [];
  timeZoneOptions: UiSelectOption[] = [];

  get hasChanges(): boolean {
    return JSON.stringify(this.preferences) !== this.originalSnapshot;
  }

  get canSave(): boolean {
    return !this.loading && !this.saving && !this.error && this.hasChanges;
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    if (this.hasChanges) this.api.applyTheme(this.originalThemeId);
  }

  load(): void {
    if (this.loading && this.originalSnapshot) return;
    this.loading = true;
    this.error = '';

    this.api.load().pipe(
      timeout(20000),
      finalize(() => { this.loading = false; })
    ).subscribe({
      next: data => this.applyLoadedData(data),
      error: error => {
        this.error = error?.name === 'TimeoutError'
          ? 'La consulta de preferencias tardó demasiado. Intenta nuevamente.'
          : String(error?.error?.error || error?.error?.message ||
            'No se pudieron cargar las preferencias de tu cuenta.');
      }
    });
  }

  private applyLoadedData(data: UserPreferencesLoadResult): void {
    this.preferences = { ...data.preferences };
    this.originalThemeId = data.preferences.themeId;
    this.originalSnapshot = JSON.stringify(this.preferences);
    this.languageOptions = data.languages.map(item => ({
      value: item.id,
      label: item.languageName?.trim() || `Idioma ${item.id}`
    }));
    this.themeOptions = data.themes.map(item => ({
      value: item.id,
      label: item.themeName?.trim() || `Tema ${item.id}`
    }));
    this.notificationOptions = data.notifications.map(item => ({
      value: item.id,
      label: item.notificationName?.trim() || `Canal ${item.id}`
    }));
    this.dateFormatOptions = data.dateFormats.map(item => ({
      value: item.id,
      label: item.formatName?.trim() || `Formato ${item.id}`
    }));
    this.timeZoneOptions = data.timeZones.map(item => ({
      value: item.id,
      label: item.timeZoneName?.trim() || `Zona horaria ${item.id}`
    }));
  }

  onLanguageChange(value: UiSelectValue): void {
    this.preferences.languageId = this.toNullableId(value);
  }

  onThemeChange(value: UiSelectValue): void {
    this.preferences.themeId = this.toNullableId(value);
    this.api.applyTheme(this.preferences.themeId);
  }

  onNotificationChange(value: UiSelectValue): void {
    this.preferences.notificationId = this.toNullableId(value);
  }

  onDateFormatChange(value: UiSelectValue): void {
    this.preferences.dateFormatId = this.toNullableId(value);
  }

  onTimeZoneChange(value: UiSelectValue): void {
    this.preferences.timeZoneId = this.toNullableId(value);
  }

  onShowThumbnailsChange(checked: boolean): void {
    this.preferences.showThumbnails = checked;
  }

  onCompactViewChange(checked: boolean): void {
    this.preferences.compactView = checked;
  }

  save(): void {
    if (!this.canSave) return;

    const payload: UserPreferences = { ...this.preferences };
    this.saving = true;
    this.api.save(payload).pipe(
      timeout(20000),
      finalize(() => { this.saving = false; })
    ).subscribe({
      next: () => {
        this.preferences = payload;
        this.originalThemeId = payload.themeId;
        this.originalSnapshot = JSON.stringify(payload);
        this.toast.success('Tus preferencias se guardaron correctamente.');
      },
      error: error => {
        this.api.applyTheme(this.preferences.themeId);
        this.toast.error(String(error?.error?.error || error?.error?.message ||
          'No se pudieron guardar tus preferencias. Vuelve a intentarlo.'));
      }
    });
  }

  private toNullableId(value: UiSelectValue): number | null {
    if (Array.isArray(value) || value === null || value === '') return null;
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  private defaultPreferences(): UserPreferences {
    return {
      languageId: null,
      themeId: null,
      notificationId: null,
      dateFormatId: null,
      timeZoneId: null,
      showThumbnails: true,
      compactView: false
    };
  }
}
