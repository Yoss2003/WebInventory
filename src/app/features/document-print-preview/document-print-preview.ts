import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { DocumentPrintTemplateService, DocumentPrintData, PrintElement, PrintTemplate } from '../../core/services/document-print-templates';
import { ToastService } from '../../shared/toast/toast.service';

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
  ngOnInit(): void {
    const id=Number(this.route.snapshot.paramMap.get('id'));
    if(!Number.isInteger(id)||id<=0){this.loading=false;this.toast.error('El identificador del comprobante no es válido.');return;}
    this.api.getDocumentData(id).subscribe({
      next: data => {
        this.data = data;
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
      documentNumber:this.data.documentNumber,issueDate:this.formatIssueDate(this.data.issueDate),currency:this.data.currency,
      subtotal:this.money(this.data.subtotal),tax:this.money(this.data.tax),total:this.money(this.data.total),
      amountInWords:this.data.amountInWords
    };
    return String(values[field]??'');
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