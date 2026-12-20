import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_URL } from '../config/api.config';

export type PrintDocumentType = '01' | '03';
export type PrintElementType = 'text' | 'field' | 'image' | 'table' | 'grid' | 'container' | 'line' | 'qr';
export interface PrintElement {
  id: string; type: PrintElementType; x: number; y: number; width: number; height: number;
  text?: string; label?: string; field?: string; imageUrl?: string; fontSize?: number; fontFamily?: string; bold?: boolean; italic?: boolean;
  align?: 'left' | 'center' | 'right'; color?: string; background?: string;
  useCompanyLogo?: boolean; lineStyle?: 'solid' | 'dashed' | 'dotted' | 'double';
  tableStyle?: 'classic' | 'minimal' | 'striped' | 'boxed'; tableColumns?: string[];
  cells?: string[][]; cellAlignments?: ('left' | 'center' | 'right')[][]; cellVerticalAlignments?: ('top' | 'middle' | 'bottom')[][];
  cellBorders?: {top:boolean;right:boolean;bottom:boolean;left:boolean}[][]; cellPadding?: number; columnWidths?: number[];
  children?: PrintElement[]; borderColor?: string; borderWidth?: number; borderRadius?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none'; padding?: number; rowGap?: number;
  name?: string; locked?: boolean; hidden?: boolean; opacity?: number; objectFit?: 'contain' | 'cover' | 'fill' | 'none'; headerBackground?: string; headerColor?: string; confidence?: 'high' | 'medium' | 'low';
  lineHeight?: number; letterSpacing?: number; underline?: boolean; textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
}
export interface PrintTemplate {
  page: { width: number; height: number; unit: 'px'; format: 'A4'; margins?: { top: number; right: number; bottom: number; left: number } };
  elements: PrintElement[];
}
export interface DocumentPrintItem { description: string; code: string; unit: string; quantity: number; unitPrice: number; taxableBase: number; tax: number; total: number; }
export interface DocumentPrintData { documentType: PrintDocumentType; documentNumber: string; issueDate: string; currency: string; issuerName: string; issuerRuc: string; issuerAddress: string; customerName: string; customerDocument: string; subtotal: number; tax: number; total: number; amountInWords: string; items: DocumentPrintItem[]; templateJson: string; templateVersion: number; qrPayload: string; }
export interface PrintTemplateResponse {
  documentType: PrintDocumentType; templateJson: string; version: number; updatedAtUtc: string;
}
export interface CompanyDocumentDesign {
  id: number; name: string; invoiceTemplateJson: string; receiptTemplateJson: string;
  isActiveForInvoice: boolean; isActiveForReceipt: boolean; version: number;
  createdAtUtc: string; updatedAtUtc: string;
}
@Injectable({ providedIn: 'root' })
export class DocumentPrintTemplateService {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_URL}/document-print-templates`;
  private readonly designsUrl = `${API_URL}/company-document-designs`;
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
  getCompanyDesigns(): Observable<CompanyDocumentDesign[]> {
    return this.http.get<CompanyDocumentDesign[]>(this.designsUrl);
  }
  saveCompanyDesign(designId: number, request: {
    name: string; invoiceTemplateJson: string; receiptTemplateJson: string; expectedVersion: number;
  }): Observable<CompanyDocumentDesign> {
    return designId > 0
      ? this.http.put<CompanyDocumentDesign>(`${this.designsUrl}/${designId}`, request)
      : this.http.post<CompanyDocumentDesign>(this.designsUrl, request);
  }
  deleteCompanyDesign(designId: number): Observable<void> {
    return this.http.delete<void>(`${this.designsUrl}/${designId}`);
  }
  setActiveCompanyDesign(designId: number, type: PrintDocumentType): Observable<CompanyDocumentDesign> {
    return this.http.put<CompanyDocumentDesign>(`${this.designsUrl}/${designId}/active/${type}`, {});
  }
  analyzeDesignImage(image: File, type: PrintDocumentType): Observable<{ templateJson: string }> {
    const form = new FormData();
    form.append('image', image);
    form.append('documentType', type);
    return this.http.post<{ templateJson: string }>(`${this.designsUrl}/analyze`, form);
  }
}