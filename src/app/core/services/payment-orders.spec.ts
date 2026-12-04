import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api.config';
import { PaymentOrdersService } from './payment-orders';

describe('PaymentOrdersService', () => {
  let service: PaymentOrdersService;
  let http: HttpTestingController;
  const baseUrl = `${API_URL}/PaymentOrders`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        PaymentOrdersService
      ]
    });
    service = TestBed.inject(PaymentOrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a provider-neutral payment order without accepting a client total', () => {
    const payload = {
      articleId: 42,
      quantity: 2,
      unitPrice: 19.9,
      customerName: 'Cliente',
      notes: null,
      operationKey: 'order-operation-key',
      detailIds: []
    };
    let received = '';

    service.createOrder(payload).subscribe(result => received = result.publicId);

    const request = http.expectOne(baseUrl);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({
      publicId: 'order-public-id',
      amount: 39.8,
      currency: 'PEN',
      status: 'AwaitingPayment',
      createdAtUtc: '2026-12-04T10:00:00Z',
      expiresAtUtc: '2026-12-04T10:10:00Z',
      itemCount: 1,
      reused: false
    });

    expect(received).toBe('order-public-id');
  });

  it('reads order state without caching', () => {
    service.getOrder('order/public-id').subscribe(result => {
      expect(result.status).toBe('AwaitingPayment');
    });

    const request = http.expectOne(`${baseUrl}/order%2Fpublic-id`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({
      publicId: 'order/public-id',
      amount: 39.8,
      currency: 'PEN',
      status: 'AwaitingPayment',
      createdAtUtc: '2026-12-04T10:00:00Z',
      expiresAtUtc: null,
      paidAtUtc: null,
      cancelledAtUtc: null,
      items: []
    });
  });

  it('creates an attempt for an explicit environment with an idempotency key', () => {
    service.createAttempt('order-id', {
      environment: 'Sandbox',
      operationKey: 'attempt-operation-key'
    }).subscribe(result => expect(result.status).toBe('Created'));

    const request = http.expectOne(`${baseUrl}/order-id/attempts`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      environment: 'Sandbox',
      operationKey: 'attempt-operation-key'
    });
    request.flush({
      attemptId: 8,
      attemptNumber: 1,
      providerCode: 'IZIPAY',
      environment: 'Sandbox',
      amount: 39.8,
      currency: 'PEN',
      status: 'Created',
      createdAtUtc: '2026-12-04T10:00:00Z',
      orderExpiresAtUtc: null,
      reused: false
    });
  });

  it('reads an attempt status without caching', () => {
    service.getAttempt('order-id', 8).subscribe(result => {
      expect(result.status).toBe('Pending');
    });

    const request = http.expectOne(`${baseUrl}/order-id/attempts/8`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-store');
    request.flush({
      attemptId: 8,
      attemptNumber: 1,
      providerCode: 'IZIPAY',
      environment: 'Sandbox',
      amount: 39.8,
      currency: 'PEN',
      status: 'Pending',
      createdAtUtc: '2026-12-04T10:00:00Z',
      expiresAtUtc: null,
      completedAtUtc: null,
      orderExpiresAtUtc: null
    });
  });

  it('cancels an order through the existing API endpoint', () => {
    service.cancelOrder('order-id').subscribe();

    const request = http.expectOne(`${baseUrl}/order-id/cancel`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    request.flush({ success: true });
  });
});
