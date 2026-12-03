import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';
import { Customer, CustomerWrite } from '../models/customer.model';
import {
  CustomerBenefit, CustomerBenefitWrite, CustomerPurchaseHistory, CustomerTypeDiscount, CustomerTypeDiscountWrite
} from '../models/customer-benefit.model';

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/Customers`;
  private readonly benefitsUrl = `${API_URL}/CustomerBenefits`;\n  private readonly typeDiscountsUrl = `${API_URL}/CustomerTypeDiscounts`;

  getCustomers(): Observable<Customer[]> {
    return this.http.get<Customer[]>(this.url);
  }
  getCustomer(id: number): Observable<Customer> {
    return this.http.get<Customer>(`${this.url}/${id}`);
  }
  createCustomer(input: CustomerWrite): Observable<Customer> {
    return this.http.post<Customer>(this.url, input);
  }
  updateCustomer(id: number, input: CustomerWrite): Observable<void> {
    return this.http.put<void>(`${this.url}/${id}`, input);
  }
  deactivateCustomer(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
  getBenefits(customerId: number, includeInactive = false): Observable<CustomerBenefit[]> {
    const suffix = includeInactive ? '?includeInactive=true' : '';
    return this.http.get<CustomerBenefit[]>(`${this.benefitsUrl}/customers/${customerId}${suffix}`);
  }
  createBenefit(customerId: number, input: CustomerBenefitWrite): Observable<CustomerBenefit> {
    return this.http.post<CustomerBenefit>(`${this.benefitsUrl}/customers/${customerId}`, input);
  }
  updateBenefit(customerId: number, benefitId: number, input: CustomerBenefitWrite): Observable<void> {
    return this.http.put<void>(`${this.benefitsUrl}/customers/${customerId}/${benefitId}`, input);
  }
  deactivateBenefit(customerId: number, benefitId: number): Observable<void> {
    return this.http.delete<void>(`${this.benefitsUrl}/customers/${customerId}/${benefitId}`);
  }
  getCustomerTypeDiscounts(): Observable<CustomerTypeDiscount[]> {
    return this.http.get<CustomerTypeDiscount[]>(this.typeDiscountsUrl);
  }
  saveCustomerTypeDiscounts(input: CustomerTypeDiscountWrite[]): Observable<CustomerTypeDiscount[]> {
    return this.http.put<CustomerTypeDiscount[]>(this.typeDiscountsUrl, input);
  }
  purchaseHistory(customerId: number): Observable<CustomerPurchaseHistory[]> {
    return this.http.get<CustomerPurchaseHistory[]>(`${this.url}/${customerId}/history`);
  }
}
