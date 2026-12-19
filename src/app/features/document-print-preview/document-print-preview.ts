import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { DocumentPrintTemplateService, DocumentPrintData, PrintElement, PrintTemplate } from '../../core/services/document-print-templates';
import { ToastService } from '../../shared/toast/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { CompanyPublicService } from '../../core/services/companies';
import { BarcodeFormat, EncodeHintType, QRCodeDecoderErrorCorrectionLevel, QRCodeWriter } from '@zxing/library';

@Component({
  selector: 'app-document-print-preview',
  standalone: true,
  imports: [CommonModule, RouterModule, UiButtonDirective],
  templateUrl: './document-print-preview.html',
  styleUrl: './document-print-preview.scss'
})
export class DocumentPrintPreviewComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(DocumentPrintTemplateService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly companies = inject(CompanyPublicService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);
  private readonly changeDetector = inject(ChangeDetectorRef);

  data: DocumentPrintData | null = null;
  template: PrintTemplate | null = null;
  loading = true;
  qrImageUrl: string | null = null;
  companyLogoUrl: string | null = null;

  get pageIndexes(): number[] {
    return Array.from({ length: this.pageCount }, (_, index) => index);
  }

  get pageCount(): number {
    if (!this.data || !this.template) return 1;
    const table = this.template.elements.find(element => element.type === 'table');
    const rowsPerPage = Math.max(1, Math.floor(((table?.height ?? 470) - 30) / 24));
    return Math.max(1, Math.ceil(this.data.items.length / rowsPerPage));
  }

  itemsForPage(pageIndex: number) {
    if (!this.data || !this.template) return [];
    const table = this.template.elements.find(element => element.type === 'table');
    const rowsPerPage = Math.max(1, Math.floor(((table?.height ?? 470) - 30) / 24));
    return this.data.items.slice(pageIndex * rowsPerPage, (pageIndex + 1) * rowsPerPage);
  }

  showOnPage(element: PrintElement, pageIndex: number): boolean {
    if (element.hidden) return false;
    if (pageIndex === this.pageCount - 1) return true;
    if (element.type === 'qr' || element.id === 'printedLegend') return false;
    return !(element.type === 'field' && ['subtotal', 'tax', 'total', 'amountInWords'].includes(element.field ?? ''));
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) document.body.classList.add('omni-document-preview-open');
    const companyId = Number(this.auth.getSession()?.companyId);
    this.companies.getActiveCompanies().subscribe({
      next: rows => { this.companyLogoUrl = this.companies.publicLogoUrl(rows.find(item => Number(item.id) === companyId)?.logoUrl); },
      error: () => { this.companyLogoUrl = null; }
    });
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.finishLoadingWithError('El identificador del comprobante no es válido.');
      return;
    }

    this.api.getDocumentData(id).subscribe({
      next: data => this.zone.run(() => {
        try {
          this.data = {
            ...data,
            items: Array.isArray(data.items) ? data.items : []
          };

          this.template = this.parseTemplate(data.templateJson);
          this.qrImageUrl = this.createQrImage(data.qrPayload);
        } catch (error) {
          console.error('[DocumentPrintPreview] No se pudo preparar la representación impresa.', error);
          this.template = null;
          this.toast.error('Los datos llegaron, pero no se pudo preparar la representación impresa.');
        } finally {
          // The HTTP response may be delivered outside Angular's zone (for example,
          // through a cached/coalesced request). Always release the loading state
          // and run change detection after processing the response.
          this.loading = false;
          this.changeDetector.detectChanges();
        }
      }),
      error: err => this.zone.run(() => {
        this.loading = false;
        this.toast.error(String(err?.error?.error || 'No se pudo recuperar el comprobante aceptado.'));
        this.changeDetector.detectChanges();
      })
    });
  }

  private parseTemplate(templateJson: string): PrintTemplate {
    const parsed = JSON.parse(templateJson) as PrintTemplate;
    if (!parsed?.page || !Array.isArray(parsed.elements)) {
      throw new Error('La estructura de la plantilla no es válida.');
    }
    return parsed;
  }

  private finishLoadingWithError(message: string): void {
    this.zone.run(() => {
      this.loading = false;
      this.toast.error(message);
      this.changeDetector.detectChanges();
    });
  }

  fieldValue(field?: string): string {
    if (!this.data || !field) return '';
    const values: Record<string, string | number> = {
      issuerName: this.data.issuerName,
      issuerRuc: this.data.issuerRuc,
      issuerAddress: this.data.issuerAddress,
      customerName: this.data.customerName,
      customerDocument: this.data.customerDocument,
      documentNumber: this.data.documentNumber,
      issueDate: this.formatIssueDate(this.data.issueDate),
      currency: this.formatCurrency(this.data.currency),
      subtotal: this.money(this.data.subtotal),
      tax: this.money(this.data.tax),
      total: this.money(this.data.total),
      amountInWords: this.data.amountInWords
    };
    return String(values[field] ?? '');
  }

  private createQrImage(payload: string): string | null {
    if (!payload) return null;
    try {
      const hints = new Map<EncodeHintType, unknown>();
      hints.set(EncodeHintType.ERROR_CORRECTION, QRCodeDecoderErrorCorrectionLevel.Q);
      hints.set(EncodeHintType.CHARACTER_SET, 'UTF-8');
      hints.set(EncodeHintType.MARGIN, 4);
      const matrix = new QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, 256, 256, hints);
      const width = matrix.getWidth();
      const height = matrix.getHeight();
      const paths: string[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (matrix.get(x, y)) paths.push(`M${x} ${y}h1v1h-1z`);
        }
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${paths.join('')}" fill="#000"/></svg>`;
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch (error) {
      console.error('[DocumentPrintPreview] No se pudo generar el QR.', error);
      return null;
    }
  }

  formatCurrency(value: string): string {
    return value === 'PEN' ? 'S/ · Soles' : value === 'USD' ? '$ · Dólares' : value === 'EUR' ? '€ · Euros' : value;
  }

  formatIssueDate(value: string): string {
    const parts = value.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
  }

  money(value: number): string {
    return new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  }

  gridCellStyle(element:PrintElement,row:number,col:number):Record<string,string>{const borders=element.cellBorders?.[row]?.[col]??{top:true,right:true,bottom:true,left:true};const width=`${element.borderWidth??1}px`;const color=element.borderColor||'#9aa4b2';const side=(enabled:boolean)=>enabled?`${width} solid ${color}`:'0 solid transparent';return {'border-top':side(borders.top),'border-right':side(borders.right),'border-bottom':side(borders.bottom),'border-left':side(borders.left),'padding':`${element.cellPadding??6}px`,'vertical-align':element.cellVerticalAlignments?.[row]?.[col]??'middle'};}
  isColumnVisible(element: PrintElement, column: string): boolean {
    return (element.tableColumns ?? ['description','quantity','unit','unitPrice','total']).includes(column);
  }

  trackById(_: number, item: PrintElement): string {
    return item.id;
  }

  print(): void {
    document.body.classList.add('omni-document-printing');
    window.addEventListener('afterprint', () => document.body.classList.remove('omni-document-printing'), { once: true });
    window.print();
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId)) {
      document.body.classList.remove('omni-document-preview-open', 'omni-document-printing');
    }
  }

  back(): void {
    void this.router.navigate(['/dashboard/facturacion']);
  }
}
