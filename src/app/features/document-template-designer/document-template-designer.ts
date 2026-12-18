import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { ToastService } from '../../shared/toast/toast.service';
import { DocumentPrintTemplateService, PrintDocumentType, PrintElement, PrintTemplate } from '../../core/services/document-print-templates';

@Component({
  selector: 'app-document-template-designer',
  standalone: true,
  imports: [CommonModule, FormsModule, UiButtonDirective, UiControlDirective, UiPageHeadingComponent],
  templateUrl: './document-template-designer.html',
  styleUrl: './document-template-designer.scss'
})
export class DocumentTemplateDesignerComponent implements OnInit {
  private readonly api = inject(DocumentPrintTemplateService);
  private readonly toast = inject(ToastService);
  @ViewChild('canvas') canvas?: ElementRef<HTMLElement>;
  documentType: PrintDocumentType = '01';
  template: PrintTemplate = this.defaultTemplate('01');
  version = 0;
  loading = true;
  private savedTemplateJson = '';
  get hasUnsavedChanges(): boolean { return JSON.stringify(this.template) !== this.savedTemplateJson; }
  saving = false;
  selectedId: string | null = null;
  zoom = 0.72;
  isPrinting = false;
  guides: { axis: 'x' | 'y'; position: number }[] = [];
  private drag?: { id: string; pointerX: number; pointerY: number; originX: number; originY: number };
  private history: PrintTemplate[] = [];
  private future: PrintTemplate[] = [];
  readonly fieldOptions = [
    { value: 'issuerName', label: 'Razón social del emisor' }, { value: 'issuerRuc', label: 'RUC del emisor' },
    { value: 'issuerAddress', label: 'Dirección del emisor' }, { value: 'customerName', label: 'Cliente' },
    { value: 'customerDocument', label: 'Documento del cliente' }, { value: 'documentNumber', label: 'Serie y número' },
    { value: 'issueDate', label: 'Fecha de emisión' }, { value: 'currency', label: 'Moneda' },
    { value: 'subtotal', label: 'Subtotal' }, { value: 'tax', label: 'IGV' }, { value: 'total', label: 'Total' },
    { value: 'amountInWords', label: 'Importe en letras' }
  ];
  get selected(): PrintElement | undefined { return this.template.elements.find(x => x.id === this.selectedId); }
  get pageStyle(): Record<string, string> {
    return { width: `${this.template.page.width}px`, height: `${this.template.page.height}px`, transform: `scale(${this.isPrinting ? 1 : this.zoom})` };
  }
  get wrapperStyle(): Record<string, string> {
    return { width: `${this.template.page.width * (this.isPrinting ? 1 : this.zoom)}px`, height: `${this.template.page.height * (this.isPrinting ? 1 : this.zoom)}px` };
  }
  ngOnInit(): void { this.load(); }
  load(): void {
    this.loading = true;
    this.api.get(this.documentType).subscribe({
      next: result => {
        try { this.template = JSON.parse(result.templateJson) as PrintTemplate; }
        catch { this.template = this.defaultTemplate(this.documentType); this.toast.error('La plantilla guardada no se pudo interpretar.'); }
        this.version = result.version;
        this.savedTemplateJson = JSON.stringify(this.template);
        this.history = []; this.future = []; this.selectedId = null; this.loading = false;
      },
      error: () => { this.loading = false; this.toast.error('No se pudo cargar el diseño de impresión.'); }
    });
  }
  changeType(value: string): void {
    if (value !== '01' && value !== '03') return;
    if (this.hasUnsavedChanges) { this.toast.error('Guarda los cambios de esta plantilla antes de cambiar de documento.'); return; }
    this.documentType = value;
    this.load();
  }
  save(): void {
    if (this.saving || this.loading) return;
    this.saving = true;
    this.api.save(this.documentType, this.template, this.version).subscribe({
      next: result => { this.version = result.version; this.savedTemplateJson = JSON.stringify(this.template); this.saving = false; this.toast.success('Plantilla guardada.'); },
      error: err => { this.saving = false; this.toast.error(String(err?.error?.error || 'No se pudo guardar la plantilla.')); }
    });
  }
  addElement(type: PrintElement['type']): void {
    this.commitHistory();
    const id = `element-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const element: PrintElement = { id, type, x: 80, y: 320 + this.template.elements.length * 12,
      width: type === 'line' ? 500 : type === 'qr' ? 100 : 260, height: type === 'line' ? 2 : type === 'qr' ? 100 : type === 'table' ? 180 : 32,
      text: type === 'text' ? 'Nuevo texto' : type === 'table' ? 'Detalle de productos' : undefined,
      field: type === 'field' ? 'documentNumber' : undefined, fontSize: 12, align: 'left', color: '#202938' };
    this.template.elements = [...this.template.elements, element];
    this.selectedId = id;
  }
  select(element: PrintElement): void { this.selectedId = element.id; }
  removeSelected(): void {
    if (!this.selectedId) return;
    const item = this.selected;
    const requiredFields = ['issuerName', 'issuerRuc', 'documentNumber', 'issueDate', 'total'];
    if (item?.type === 'qr' || item?.type === 'table' || (item?.type === 'field' && requiredFields.includes(item.field ?? ''))) {
      this.toast.error('Este elemento es obligatorio en la representación impresa y no se puede eliminar.');
      return;
    }
    this.commitHistory();
    this.template.elements = this.template.elements.filter(x => x.id !== this.selectedId);
    this.selectedId = null;
  }
  duplicateSelected(): void {
    const item = this.selected;
    if (!item) return;
    this.commitHistory();
    const copy = { ...item, id: `element-${Date.now()}`, x: Math.min(item.x + 18, 794 - item.width), y: Math.min(item.y + 18, 1123 - item.height) };
    this.template.elements = [...this.template.elements, copy]; this.selectedId = copy.id;
  }
  align(mode: 'left'|'center'|'right'|'top'|'middle'|'bottom'): void {
    const item = this.selected; if (!item) return;
    this.commitHistory();
    if (mode === 'left') item.x = 24;
    if (mode === 'center') item.x = (this.template.page.width - item.width) / 2;
    if (mode === 'right') item.x = this.template.page.width - item.width - 24;
    if (mode === 'top') item.y = 24;
    if (mode === 'middle') item.y = (this.template.page.height - item.height) / 2;
    if (mode === 'bottom') item.y = this.template.page.height - item.height - 24;
    this.guides = [];
  }
  startDrag(event: PointerEvent, item: PrintElement): void {
    if ((event.target as HTMLElement).closest('input,button,select,textarea')) return;
    event.preventDefault(); event.stopPropagation(); this.commitHistory(); this.select(item);
    const rect = this.canvas?.nativeElement.getBoundingClientRect();
    const scale = rect ? rect.width / this.template.page.width : this.zoom;
    this.drag = { id: item.id, pointerX: event.clientX, pointerY: event.clientY, originX: item.x, originY: item.y };
    this.dragScale = scale || this.zoom;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  private dragScale = 1;
  @HostListener('document:pointermove', ['$event'])
  moveDrag(event: PointerEvent): void {
    if (!this.drag) return;
    const item = this.template.elements.find(x => x.id === this.drag!.id); if (!item) return;
    let x = this.drag.originX + (event.clientX - this.drag.pointerX) / this.dragScale;
    let y = this.drag.originY + (event.clientY - this.drag.pointerY) / this.dragScale;
    const snap = this.snapPosition(item, x, y);
    x = snap.x; y = snap.y; this.guides = snap.guides;
    item.x = Math.max(0, Math.min(this.template.page.width - item.width, x));
    item.y = Math.max(0, Math.min(this.template.page.height - item.height, y));
  }
  @HostListener('document:pointerup')
  endDrag(): void { this.drag = undefined; this.guides = []; }
  private snapPosition(item: PrintElement, x: number, y: number): {x:number;y:number;guides:{axis:'x'|'y';position:number}[]} {
    const threshold = 7, guides: {axis:'x'|'y';position:number}[] = [];
    const xs = [0, 397, 794, ...this.template.elements.filter(e=>e.id!==item.id).flatMap(e=>[e.x,e.x+e.width/2,e.x+e.width])];
    const ys = [0, 561.5, 1123, ...this.template.elements.filter(e=>e.id!==item.id).flatMap(e=>[e.y,e.y+e.height/2,e.y+e.height])];
    const nearest = (values:number[], points:number[]) => {
      let best:{delta:number;position:number}|undefined;
      for (const edge of points) for (const target of values) {
        const delta=target-edge;
        if (Math.abs(delta)<=threshold && (!best || Math.abs(delta)<Math.abs(best.delta))) best={delta,position:target};
      }
      return best;
    };
    const sx=nearest(xs,[x,x+item.width/2,x+item.width]);
    const sy=nearest(ys,[y,y+item.height/2,y+item.height]);
    if(sx){x+=sx.delta;guides.push({axis:'x',position:sx.position});}
    if(sy){y+=sy.delta;guides.push({axis:'y',position:sy.position});}
    return {x,y,guides};
  }
  undo(): void {
    const previous=this.history.pop(); if(!previous)return;
    this.future.push(structuredClone(this.template)); this.template=previous;
  }
  redo(): void {
    const next=this.future.pop(); if(!next)return;
    this.history.push(structuredClone(this.template)); this.template=next;
  }
  private commitHistory(): void {
    this.history.push(structuredClone(this.template)); if(this.history.length>60)this.history.shift(); this.future=[];
  }
  reset(): void {
    this.commitHistory(); this.template=this.defaultTemplate(this.documentType); this.selectedId=null;
  }
  @HostListener('window:beforeunload', ['$event'])
  warnUnsavedChanges(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges) { event.preventDefault(); event.returnValue = ''; }
  }
  printPreview(): void {
    this.isPrinting = true;
    window.addEventListener('afterprint', () => { this.isPrinting = false; }, { once: true });
    window.print();
  }
  trackById(_: number, item: PrintElement): string { return item.id; }
  displayField(field?: string): string { return this.fieldOptions.find(x=>x.value===field)?.label ?? field ?? ''; }
  private defaultTemplate(type: PrintDocumentType): PrintTemplate {
    const title=type==='01'?'FACTURA ELECTRÓNICA':'BOLETA DE VENTA ELECTRÓNICA';
    return { page:{width:794,height:1123,unit:'px',format:'A4'}, elements:[
      {id:'issuer',type:'field',x:40,y:38,width:360,height:30,field:'issuerName',fontSize:18,bold:true},
      {id:'title',type:'text',x:420,y:38,width:334,height:34,text:title,fontSize:18,bold:true,align:'right'},
      {id:'address',type:'field',x:40,y:78,width:360,height:42,field:'issuerAddress',fontSize:11},
      {id:'ruc',type:'field',x:420,y:82,width:334,height:24,field:'issuerRuc',label:'RUC:',fontSize:13,bold:true,align:'right'},
      {id:'number',type:'field',x:420,y:116,width:334,height:28,field:'documentNumber',fontSize:16,bold:true,align:'right'},
      {id:'customer',type:'field',x:40,y:190,width:500,height:26,field:'customerName',label:'Cliente:',fontSize:13,bold:true},
      {id:'customerDoc',type:'field',x:40,y:222,width:500,height:24,field:'customerDocument',label:'Documento:',fontSize:11},
      {id:'date',type:'field',x:560,y:190,width:194,height:24,field:'issueDate',label:'Fecha:',fontSize:11,align:'right'},
      {id:'currency',type:'field',x:560,y:222,width:194,height:24,field:'currency',label:'Moneda:',fontSize:11,align:'right'},
      {id:'table',type:'table',x:40,y:285,width:714,height:470,text:'Detalle de productos',fontSize:11},
      {id:'amountWords',type:'field',x:40,y:800,width:420,height:56,field:'amountInWords',fontSize:10,align:'left'},
      {id:'subtotal',type:'field',x:500,y:800,width:254,height:24,field:'subtotal',label:'Subtotal:',fontSize:12,align:'right'},
      {id:'tax',type:'field',x:500,y:830,width:254,height:24,field:'tax',label:'IGV:',fontSize:12,align:'right'},
      {id:'total',type:'field',x:500,y:870,width:254,height:32,field:'total',label:'TOTAL:',fontSize:17,bold:true,align:'right'},
      {id:'qr',type:'qr',x:40,y:930,width:150,height:150,fontSize:10,bold:false,align:'left'},
      {id:'printedLegend',type:'text',x:210,y:1050,width:544,height:24,text:type==='01'?'Representación impresa de la factura electrónica':'Representación impresa de la boleta de venta electrónica',fontSize:10,bold:false,align:'right'}
    ]};
  }
}