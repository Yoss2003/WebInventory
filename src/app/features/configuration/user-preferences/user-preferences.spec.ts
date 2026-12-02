import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { AccessService } from '../../../core/services/access';
import { CompanyRegionalSettingsService } from '../../../core/services/company-regional-settings';
import { CompanySettingsService } from '../../../core/services/company-settings';
import { UserPreferencesLoadResult, UserPreferencesService } from '../../../core/services/user-preferences';
import { ToastService } from '../../../shared/toast/toast.service';
import { UserPreferencesComponent } from './user-preferences';

describe('UserPreferencesComponent', () => {
  let loadResult$: Subject<UserPreferencesLoadResult>;
  let fixture: ReturnType<typeof TestBed.createComponent<UserPreferencesComponent>>;

  beforeEach(async () => {
    loadResult$ = new Subject<UserPreferencesLoadResult>();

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
        { provide: CompanySettingsService, useValue: {} },
        { provide: CompanyRegionalSettingsService, useValue: {} },
        {
          provide: AccessService,
          useValue: { me: vi.fn(() => of({ isAdministrator: false, permissions: [] })) }
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(UserPreferencesComponent);
  });

  it('leaves the loading state when the preference request completes in zoneless mode', async () => {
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
});
