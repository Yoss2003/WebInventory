import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';

export type PrintDocumentType = '01' | '03';
export type PrintElementType = 'text' | 'field' | 'image' | 'table' | 'line' | 'qr';
export interface PrintElement {
  id: string; type: PrintElementType; x: number; y: number; width: number; height: number;
  text?: string; label?: string; field?: string; imageUrl?: string; fontSize?: number; fontFamily?: string; bold?: boolean; italic?: boolean;
  align?: 'left' | 'center' | 'right'; color?: string; background?: string;
  useCompanyLogo?: boolean; lineStyle?: 'solid' | 'dashed' | 'dotted' | 'double';
  tableStyle?: 'classic' | 'minimal' | 'striped' | 'boxed'; tableColumns?: string[];
}
export interface PrintTemplate {
  page: { width: number; height: number; unit: 'px'; format: 'A4' };
  elements: PrintElement[];
}
export interface DocumentPrintItem { description: string; code: string; unit: string; quantity: number; unitPrice: number; taxableBase: number; tax: number; total: number; }
export interface DocumentPrintData { documentType: PrintDocumentType; documentNumber: string; issueDate: string; currency: string; issuerName: string; issuerRuc: string; issuerAddress: string; customerName: string; customerDocument: string; subtotal: number; tax: number; total: number; amountInWords: string; items: DocumentPrintItem[]; templateJson: string; templateVersion: number; qrPayload: string; }
export interface PrintTemplateResponse {
  documentType: PrintDocumentType; templateJson: string; version: number; updatedAtUtc: string;
}
@Injectable({ providedIn: 'root' })
export class DocumentPrintTemplateService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/document-print-templates`;
  get(type: PrintDocumentType): Observable<PrintTemplateResponse> {
    return this.http.get<PrintTemplateResponse>(`${this.url}/${type}`);
  }
  getDocumentData(id: number): Observable<DocumentPrintData> {
    return this.http.get<DocumentPrintData>(`${this.url}/documents/${id}`);
  }
  save(type: PrintDocumentType, template: PrintTemplate, expectedVersion: number): Observable<PrintTemplateResponse> {
    return this.http.put<PrintTemplateResponse>(`${this.url}/${type}`, {
      templateJson: JSON.stringify(template), expectedVersion
    });
  }
}