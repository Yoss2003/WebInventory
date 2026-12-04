import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';

export interface CreateQrPaymentOrderRequest {
  articleId: number;
  quantity: number;
  unitPrice: number;
  customerName: string | null;
  notes: string | null;
  operationKey: string;
  detailIds?: number[];
  customerId?: number | null;
  customerBenefitId?: number | null;
}

export interface PaymentOrderCreateResponse {
  publicId: string;
  amount: number;
  currency: string;
  status: string;
  createdAtUtc: string;
  expiresAtUtc: string | null;
  itemCount: number;
  reused: boolean;
}

export interface PaymentOrderReadItem {
  articleId: number;
  articleName: string | null;
  articleCode: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  trackingMode: string;
}

export interface PaymentOrderReadResponse {
  publicId: string;
  amount: number;
  currency: string;
  status: string;
  createdAtUtc: string;
  expiresAtUtc: string | null;
  paidAtUtc: string | null;
  cancelledAtUtc: string | null;
  items: PaymentOrderReadItem[];
}

export type PaymentProviderEnvironment = 'Sandbox' | 'Production';

export interface CreatePaymentAttemptRequest {
  environment: PaymentProviderEnvironment;
  operationKey: string;
}

export interface PaymentAttemptCreateResponse {
  attemptId: number;
  attemptNumber: number;
  providerCode: string;
  environment: PaymentProviderEnvironment;
  amount: number;
  currency: string;
  status: string;
  createdAtUtc: string;
  orderExpiresAtUtc: string | null;
  reused: boolean;
}

export interface PaymentAttemptReadResponse {
  attemptId: number;
  attemptNumber: number;
  providerCode: string;
  environment: PaymentProviderEnvironment;
  amount: number;
  currency: string;
  status: string;
  createdAtUtc: string;
  expiresAtUtc: string | null;
  completedAtUtc: string | null;
  orderExpiresAtUtc: string | null;
}

const NO_STORE = new HttpHeaders({ 'Cache-Control': 'no-store' });

/**
 * Typed client for the provider-neutral payment-order endpoints already available in the API.
 * It deliberately does not create provider tokens, load an SDK, or infer QR payload formats.
 */
@Injectable({ providedIn: 'root' })
export class PaymentOrdersService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/PaymentOrders`;

  createOrder(request: CreateQrPaymentOrderRequest): Observable<PaymentOrderCreateResponse> {
    return this.http.post<PaymentOrderCreateResponse>(this.url, request, {
      headers: NO_STORE
    });
  }

  getOrder(publicId: string): Observable<PaymentOrderReadResponse> {
    return this.http.get<PaymentOrderReadResponse>(this.orderUrl(publicId), {
      headers: NO_STORE
    });
  }

  cancelOrder(publicId: string): Observable<unknown> {
    return this.http.post<unknown>(`${this.orderUrl(publicId)}/cancel`, {}, {
      headers: NO_STORE
    });
  }

  createAttempt(
    publicId: string,
    request: CreatePaymentAttemptRequest
  ): Observable<PaymentAttemptCreateResponse> {
    return this.http.post<PaymentAttemptCreateResponse>(
      `${this.orderUrl(publicId)}/attempts`,
      request,
      { headers: NO_STORE }
    );
  }

  getAttempt(publicId: string, attemptId: number): Observable<PaymentAttemptReadResponse> {
    return this.http.get<PaymentAttemptReadResponse>(
      `${this.orderUrl(publicId)}/attempts/${attemptId}`,
      { headers: NO_STORE }
    );
  }

  private orderUrl(publicId: string): string {
    return `${this.url}/${encodeURIComponent(publicId)}`;
  }
}
