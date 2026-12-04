import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_URL } from '../config/api.config';
import { CompanySettingsService, CompanySettingsWrite } from './company-settings';

describe('CompanySettingsService', () => {
  let service: CompanySettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        CompanySettingsService
      ]
    });
    service = TestBed.inject(CompanySettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads company settings without caching the response', () => {
    service.get().subscribe(settings => {
      expect(settings.companyId).toBe(12);
      expect(settings.dateFormatId).toBe(1);
      expect(settings.timeZoneId).toBe(2);
    });

    const request = http.expectOne(`${API_URL}/CompanySettings`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({
      companyId: 12,
      applyLateFee: false,
      lateFeePercentage: null,
      graceDays: 0,
      dateFormatId: 1,
      timeZoneId: 2,
      qrBilletera: null,
      configurationSource: 'company',
      legacyProfileCount: 1,
      requiresLegacyReview: false
    });
  });

  it('loads only the company wallet QR through the POS-scoped endpoint', () => {
    service.getWalletQr().subscribe(result => {
      expect(result).toEqual({ qrBilletera: 'wallet-qr-payload' });
    });

    const request = http.expectOne(`${API_URL}/CompanySettings/wallet-qr`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({ qrBilletera: 'wallet-qr-payload' });
  });

  it('sends only non-secret company settings', () => {
    const payload: CompanySettingsWrite = {
      applyLateFee: true,
      lateFeePercentage: 0.5,
      graceDays: 3,
      dateFormatId: 1,
      timeZoneId: 2,
      qrBilletera: null,
    };

    service.save(payload).subscribe();
    const request = http.expectOne(`${API_URL}/CompanySettings`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(payload);
    request.flush(null);
  });

  it('loads regional catalogs as company configuration data', () => {
    service.loadCatalogs().subscribe(catalogs => {
      expect(catalogs.dateFormats).toEqual([{ id: 1, formatName: 'dd/MM/yyyy' }]);
      expect(catalogs.timeZones).toEqual([{ id: 2, timeZoneName: 'America/Lima' }]);
    });
    const dates = http.expectOne(`${API_URL}/DateFormats`);
    const zones = http.expectOne(`${API_URL}/TimeZoneItems`);
    dates.flush([{ id: 1, formatName: 'dd/MM/yyyy' }]);
    zones.flush([{ id: 2, timeZoneName: 'America/Lima' }]);
  });
});
