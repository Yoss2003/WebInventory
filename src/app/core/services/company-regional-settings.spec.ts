import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_URL } from '../config/api.config';
import { CompanyRegionalSettingsService } from './company-regional-settings';

describe('CompanyRegionalSettingsService', () => {
  let service: CompanyRegionalSettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        CompanyRegionalSettingsService
      ]
    });
    service = TestBed.inject(CompanyRegionalSettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the company date format and timezone for the authenticated session', () => {
    service.load().subscribe(configuration => {
      expect(configuration).toEqual({
        dateFormat: 'MM/dd/yyyy',
        timeZone: 'America/Lima'
      });
    });

    const regional = http.expectOne(`${API_URL}/CompanySettings/regional`);
    const formats = http.expectOne(`${API_URL}/DateFormats`);
    const zones = http.expectOne(`${API_URL}/TimeZoneItems`);

    expect(regional.request.method).toBe('GET');
    expect(regional.request.headers.get('Cache-Control')).toBe('no-store');
    regional.flush({ companyId: 7, dateFormatId: 2, timeZoneId: 5 });
    formats.flush([
      { id: 1, formatName: 'dd/MM/yyyy' },
      { id: 2, formatName: 'MM/dd/yyyy' }
    ]);
    zones.flush([{ id: 5, timeZoneName: 'America/Lima' }]);

    expect(service.current()).toEqual({
      dateFormat: 'MM/dd/yyyy',
      timeZone: 'America/Lima'
    });
  });

  it('falls back to safe defaults when regional settings are unavailable', () => {
    service.load().subscribe(configuration => {
      expect(configuration).toEqual({
        dateFormat: 'dd/MM/yyyy',
        timeZone: null
      });
    });

    http.expectOne(`${API_URL}/CompanySettings/regional`).flush(
      { error: 'forbidden' },
      { status: 403, statusText: 'Forbidden' }
    );
    http.expectOne(`${API_URL}/DateFormats`).flush([]);
    http.expectOne(`${API_URL}/TimeZoneItems`).flush([]);
  });

  it('can reset cached regional preferences when the session closes', () => {
    service.current.set({ dateFormat: 'yyyy-MM-dd', timeZone: 'UTC' });
    service.reset();
    expect(service.current()).toEqual({
      dateFormat: 'dd/MM/yyyy',
      timeZone: null
    });
  });
});
