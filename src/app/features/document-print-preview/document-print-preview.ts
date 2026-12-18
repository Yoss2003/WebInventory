import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { DocumentPrintTemplateService, DocumentPrintData, PrintElement, PrintTemplate } from '../../core/services/document-print-templates';
import { ToastService } from '../../shared/toast/toast.service';
import { BarcodeFormat, EncodeHintType, QRCodeDecoderErrorCorrectionLevel, QRCodeWriter } from '@zxing/library';

@Component({
  selector: 'app-document-print-preview',
  standalone: true,
  imports: [CommonModule, RouterModule, UiButtonDirective],
  templateUrl: './document-print-preview.html',
  styleUrl: './document-print-preview.scss'
})
export class DocumentPrintPreviewComponent implements OnInit {
  private readonly route=inject(ActivatedRoute);
  private readonly router=inject(Router);
  private readonly api=inject(DocumentPrintTemplateService);
  private readonly toast=inject(ToastService);
  data: DocumentPrintData | null=null;
  template: PrintTemplate | null=null;
  loading=true;
  qrImageUrl: string | null = null;
  get pageIndexes(): number[] { return Array.from({length:this.pageCount},(_,index)=>index); }
  get pageCount(): number {
    if (!this.data || !this.template) return 1;
    const table=this.template.elements.find(element=>element.type==='table');
    const rowsPerPage=Math.max(1,Math.floor(((table?.height ?? 470)-30)/24));
    return Math.max(1,Math.ceil(this.data.items.length/rowsPerPage));
  }
  itemsForPage(pageIndex:number) {
    if (!this.data || !this.template) return [];
    const table=this.template.elements.find(element=>element.type==='table');
    const rowsPerPage=Math.max(1,Math.floor(((table?.height ?? 470)-30)/24));
    return this.data.items.slice(pageIndex*rowsPerPage,(pageIndex+1)*rowsPerPage);
  }
  showOnPage(element:PrintElement,pageIndex:number):boolean {
    if (pageIndex===this.pageCount-1) return true;
    if (element.type==='qr' || element.id==='printedLegend') return false;
    return !(element.type==='field' && ['subtotal','tax','total','amountInWords'].includes(element.field ?? ''));
  }
  ngOnInit(): void {
    const id=Number(this.route.snapshot.paramMap.get('id'));
    if(!Number.isInteger(id)||id<=0){this.loading=false;this.toast.error('El identificador del comprobante no es válido.');return;}
    this.api.getDocumentData(id).subscribe({
      next: data => {
        this.data = data;
        this.qrImageUrl = this.createQrImage(data.qrPayload);
        try { this.template = JSON.parse(data.templateJson) as PrintTemplate; }
        catch { this.toast.error('La plantilla guardada en el comprobante no se puede interpretar.'); }
        this.loading = false;
      },
      error: err => { this.loading = false; this.toast.error(String(err?.error?.error || 'No se pudo recuperar el comprobante aceptado.')); }
    });
  }
  fieldValue(field?: string): string {
    if(!this.data||!field)return '';
    const values:Record<string,string|number>={
      issuerName:this.data.issuerName,issuerRuc:this.data.issuerRuc,issuerAddress:this.data.issuerAddress,
      customerName:this.data.customerName,customerDocument:this.data.customerDocument,
      documentNumber:this.data.documentNumber,issueDate:this.formatIssueDate(this.data.issueDate),currency:this.formatCurrency(this.data.currency),
      subtotal:this.money(this.data.subtotal),tax:this.money(this.data.tax),total:this.money(this.data.total),
      amountInWords:this.data.amountInWords
    };
    return String(values[field]??'');
  }

  private createQrImage(payload:string):string|null {
    if(!payload)return null;
    try {
      const hints = new Map<EncodeHintType, unknown>();
      hints.set(EncodeHintType.ERROR_CORRECTION, QRCodeDecoderErrorCorrectionLevel.Q);
      hints.set(EncodeHintType.CHARACTER_SET, 'UTF-8');
      hints.set(EncodeHintType.MARGIN, 4);
      const matrix = new QRCodeWriter().encode(payload, BarcodeFormat.QR_CODE, 256, 256, hints);
      const width=matrix.getWidth(), height=matrix.getHeight();
      const paths:string[]=[];
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(matrix.get(x,y))paths.push(`M${x} ${y}h1v1h-1z`);
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${paths.join('')}" fill="#000"/></svg>`;
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } catch { return null; }
  }
  formatCurrency(value:string):string {
    return value==='PEN'?'S/ · Soles':value==='USD'?'$ · Dólares':value==='EUR'?'€ · Euros':value;
  }
  formatIssueDate(value:string):string {
    const parts=value.split('-');
    return parts.length===3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
  }
  money(value:number):string { return new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value); }
  trackById(_:number,item:PrintElement):string{return item.id;}
  print():void{window.print();}
  back():void{void this.router.navigate(['/dashboard/facturacion']);}
}