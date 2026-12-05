import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { API_URL } from '../config/api.config';
import { UserSecurityService } from './user-security.service';

describe('UserSecurityService', () => {
  let service: UserSecurityService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        UserSecurityService
      ]
    });

    service = TestBed.inject(UserSecurityService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the 2FA state from the active-company endpoint without cache', () => {
    service.getTwoFactorStatus(42).subscribe(status => {
      expect(status.isTwoFactorEnabled).toBe(true);
    });

    const request = http.expectOne(`${API_URL}/Users/42/2fa`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({ isTwoFactorEnabled: true });
  });

  it('sends the 2FA activation code as a JSON object', () => {
    service.enableTwoFactor(42, '123456').subscribe();

    const request = http.expectOne(`${API_URL}/Users/42/enable-2fa`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ code: '123456' });
    expect(request.request.detectContentTypeHeader()).toBe('application/json');

    request.flush({ mensaje: 'Activado' });
  });
});
