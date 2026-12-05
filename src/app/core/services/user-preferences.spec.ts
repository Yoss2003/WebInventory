import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CompanyThemeService } from '../../shared/ui/services/company-theme.service';
import { API_URL } from '../config/api.config';
import { UserPreferences, UserPreferencesService } from './user-preferences';

describe('UserPreferencesService', () => {
  let service: UserPreferencesService;
  let http: HttpTestingController;
  const themeSpy = {
    setAppearance: vi.fn(),
    setDisplayPreferences: vi.fn()
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        UserPreferencesService,
        { provide: CompanyThemeService, useValue: themeSpy }
      ]
    });
    service = TestBed.inject(UserPreferencesService);
    http = TestBed.inject(HttpTestingController);
    themeSpy.setAppearance.mockClear();
    themeSpy.setDisplayPreferences.mockClear();
  });

  afterEach(() => http.verify());

  const preferences: UserPreferences = {
    languageId: 1,
    themeId: 1,
    notificationId: null,
    showThumbnails: true,
    compactView: false,
    reduceMotion: false
  };

  it('reads only the authenticated user preference endpoint', () => {
    service.getCurrent().subscribe(result => expect(result).toEqual(preferences));
    const request = http.expectOne(`${API_URL}/Profiles/me/preferences`);
    expect(request.request.method).toBe('GET');
    request.flush(preferences);
    expect(themeSpy.setAppearance).toHaveBeenCalledWith('light');
    expect(themeSpy.setDisplayPreferences).toHaveBeenCalledWith(true, false, false);
  });

  it('persists the full personal preference contract and applies its appearance', () => {
    service.save(preferences).subscribe();
    const request = http.expectOne(`${API_URL}/Profiles/me/preferences`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(preferences);
    request.flush(null);
    expect(themeSpy.setAppearance).toHaveBeenCalledWith('light');
    expect(themeSpy.setDisplayPreferences).toHaveBeenCalledWith(true, false, false);
  });

  it('uses the dark default for an unset or unknown theme id', () => {
    service.applyTheme(null);
    service.applyTheme(99);
    expect(themeSpy.setAppearance).toHaveBeenCalledWith('dark');
    expect(themeSpy.setAppearance).toHaveBeenCalledTimes(2);
  });

  it('applies compact and thumbnail preferences as shared document attributes, including reduced motion', () => {
    service.applyPreferences({ ...preferences, showThumbnails: false, compactView: true, reduceMotion: true });
    expect(themeSpy.setDisplayPreferences).toHaveBeenCalledWith(false, true, true);
  });
});
