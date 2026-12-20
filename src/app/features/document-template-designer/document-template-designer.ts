import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiSelectComponent } from '../../shared/ui/components/ui-select/ui-select.component';
import { InvInfoTooltipDirective } from '../../shared/ui/directives/inv-info-tooltip.directive';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import { AuthService } from '../../core/services/auth.service';
import { CompanyPublicService } from '../../core/services/companies';
import { ToastService } from '../../shared/toast/toast.service';
import { DocumentPrintTemplateService, PrintDocumentType, PrintElement, PrintTemplate, CompanyDocumentDesign } from '../../core/services/document-print-templates';
import { LoadingIndicatorComponent } from '../../shared/loading/loading-indicator';

@Component({
  selector: 'app-document-template-designer',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatTooltipModule, InvInfoTooltipDirective, UiButtonDirective, UiControlDirective, UiSelectComponent, ModalShellComponent, LoadingIndicatorComponent],
  templateUrl: './document-template-designer.html',
  styleUrl: './document-template-designer.scss'
})
export class DocumentTemplateDesignerComponent implements OnInit, OnDestroy {
  private readonly api = inject(DocumentPrintTemplateService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly companies = inject(CompanyPublicService);
  private readonly modalStandards = inject(ModalStandardService);
  private designsDialogRef: { close: () => void } | null = null;
  @ViewChild('designsModal') designsModal?: TemplateRef<unknown>;
  companyLogoUrl: string | null = null;
  companyDesigns: CompanyDocumentDesign[] = [];
  selectedDesignId = 0;
  designName = '';
  private savedDesignName = '';
  isManager = false;
  analyzingImage = false;
  private invoiceDesignJson = '';
  private receiptDesignJson = '';
  private designVersion = 0;
  clipboardElement: PrintElement | null = null;
  private pendingMarqueeTimer?: ReturnType<typeof setTimeout>;
  private pendingMarquee?: {x:number;y:number;pointerId:number;target:HTMLElement};
  private referencePan?: {x:number;y:number;scrollLeft:number;scrollTop:number};
  private canvasPan?: {x:number;y:number;scrollLeft:number;scrollTop:number;area:HTMLElement};
  childSelectedIds:string[]=[];
  childGuides:{axis:'x'|'y';position:number}[]=[];
  private childGroupOrigins:{id:string;x:number;y:number}[]=[];
  @ViewChild('canvas') canvas?: ElementRef<HTMLElement>;
  documentType: PrintDocumentType = '01';
  template: PrintTemplate = this.defaultTemplate('01');
  version = 0;
  loading = true;
  private savedTemplateJson = '';
  get hasUnsavedChanges(): boolean { return JSON.stringify(this.template) !== this.savedTemplateJson || this.designName !== this.savedDesignName; }
  saving = false;
  selectedId: string | null = null;
  zoom = 0.72;
  isPrinting = false;
  guides: { axis: 'x' | 'y'; position: number }[] = [];
  selectedIds: string[] = [];
  marquee: { startX: number; startY: number; x: number; y: number; width: number; height: number } | null = null;
  marqueePulse:{x:number;y:number}|null=null;
  marginLockX=false; marginLockY=false; marginLockGeneral=false;
  alignReference:'margins'|'elements'='margins'; toolboxCollapsed=false; propertiesCollapsed=false; mobileView:'canvas'|'elements'|'properties'='canvas'; mobileViewportWidth=typeof window!=='undefined'?window.innerWidth:1024;
  previewWithCompanyData=false; companyPreviewData:any=null;
  referenceZoom=1;
  referenceFitMode:'contain'|'cover'|'fill'|'natural'='contain';
  private childDrag?:{parentId:string;childId:string;pointerX:number;pointerY:number;originX:number;originY:number;originWidth?:number;originHeight?:number;originChildX?:number;originChildY?:number;scale:number;mode?:'move'|'resize';handle?:string};
  referenceImageUrl: string | null = null;
  referenceImageName = '';
  activeGridCell: {id:string;row:number;col:number} | null = null;
  showReference = true;
  referenceOverlay = false;
  referenceOverlayOpacity = 0.35;
  readonly childResizeHandles=['nw','n','ne','e','se','s','sw','w'];
  private referenceObjectUrl: string | null = null;
  private groupDragOrigins: { id: string; x: number; y: number }[] = [];
  private drag?: { id: string; pointerX: number; pointerY: number; originX: number; originY: number; originWidth: number; originHeight: number; mode: 'move' | 'resize'; handle?: string };
  private history: PrintTemplate[] = [];
  private future: PrintTemplate[] = [];
  readonly presetOptions = [
    { id: 'corporate', name: 'Corporativo', description: 'Encabezado equilibrado y datos ordenados.' },
    { id: 'minimal', name: 'Minimalista', description: 'Líneas limpias y jerarquía tipográfica.' },
    { id: 'executive', name: 'Ejecutivo', description: 'Bloque lateral para identidad y totales.' },
    { id: 'compact', name: 'Comercial', description: 'Distribución compacta para lectura rápida.' }
  ];
  activePresetId = '';
  shortcutFeedback = '';
  private shortcutFeedbackTimer?: ReturnType<typeof setTimeout>;
  readonly fontFamilyOptions = [
    { value: 'Arial, sans-serif', label: 'Arial' },
    { value: 'Helvetica, sans-serif', label: 'Helvetica' },
    { value: 'Verdana, sans-serif', label: 'Verdana' },
    { value: 'Tahoma, sans-serif', label: 'Tahoma' },
    { value: 'Trebuchet MS, sans-serif', label: 'Trebuchet MS' },
    { value: 'Georgia, serif', label: 'Georgia' },
    { value: 'Times New Roman, serif', label: 'Times New Roman' },
    { value: 'Courier New, monospace', label: 'Courier New' }
  ];
  readonly tableColumnOptions = [
    { value: 'description', label: 'Descripción' }, { value: 'code', label: 'Código' },
    { value: 'quantity', label: 'Cantidad' }, { value: 'unit', label: 'Unidad' },
    { value: 'unitPrice', label: 'Precio unitario' }, { value: 'taxableBase', label: 'Base imponible' },
    { value: 'tax', label: 'IGV' }, { value: 'total', label: 'Importe' }
  ];
  readonly tableStyleOptions = [
    { value: 'classic', label: 'Clásica' }, { value: 'minimal', label: 'Minimalista' },
    { value: 'striped', label: 'Filas alternadas' }, { value: 'boxed', label: 'Cuadrícula' }
  ];
  readonly lineStyleOptions = [
    { value: 'solid', label: 'Continua' }, { value: 'dashed', label: 'Discontinua' },
    { value: 'dotted', label: 'Punteada' }, { value: 'double', label: 'Doble' }
  ];
  readonly alignOptions = [
    { value: 'left', label: 'Izquierda' }, { value: 'center', label: 'Centro' }, { value: 'right', label: 'Derecha' }
  ];
  readonly fieldOptions = [
    { value: 'issuerName', label: 'Razón social del emisor' }, { value: 'issuerRuc', label: 'RUC del emisor' },
    { value: 'issuerAddress', label: 'Dirección del emisor' }, { value: 'customerName', label: 'Cliente' },
    { value: 'customerDocument', label: 'Documento del cliente' }, { value: 'documentNumber', label: 'Serie y número' },
    { value: 'issueDate', label: 'Fecha de emisión' }, { value: 'currency', label: 'Moneda' },
    { value: 'subtotal', label: 'Subtotal' }, { value: 'tax', label: 'IGV' }, { value: 'total', label: 'Total' },
    { value: 'amountInWords', label: 'Importe en letras' }
  ];
  get selected(): PrintElement | undefined { return this.template.elements.find(x => x.id === this.selectedId); }
  get selectedElements(): PrintElement[] { return this.template.elements.filter(x => this.selectedIds.includes(x.id)); }
  isSelected(id: string): boolean { return !this.isPrinting && this.selectedIds.includes(id); }
  get pageMargins() { return this.template.page.margins ?? (this.template.page.margins={top:24,right:24,bottom:24,left:24}); }
  get verticalMargin():number{return this.pageMargins.top;} set verticalMargin(v:number){const n=this.clampMargin(v);this.pageMargins.top=n;this.pageMargins.bottom=n;}
  get horizontalMargin():number{return this.pageMargins.left;} set horizontalMargin(v:number){const n=this.clampMargin(v);this.pageMargins.left=n;this.pageMargins.right=n;}
  get uniformMargin():number{return this.pageMargins.top;} set uniformMargin(v:number){const n=this.clampMargin(v);this.pageMargins.top=n;this.pageMargins.right=n;this.pageMargins.bottom=n;this.pageMargins.left=n;}
  private clampMargin(v:number):number{return Math.max(0,Math.min(300,Number(v)||0));}
  setMarginLockX(v:boolean):void{this.marginLockX=v;if(v){this.marginLockY=false;this.marginLockGeneral=false;this.verticalMargin=this.pageMargins.top;}}
  setMarginLockY(v:boolean):void{this.marginLockY=v;if(v){this.marginLockX=false;this.marginLockGeneral=false;this.horizontalMargin=this.pageMargins.left;}}
  setMarginLockGeneral(v:boolean):void{this.marginLockGeneral=v;if(v){this.marginLockX=false;this.marginLockY=false;this.uniformMargin=this.pageMargins.top;}}
  setPageMargin(side:'top'|'right'|'bottom'|'left',value:number):void{const n=this.clampMargin(value);if(this.marginLockGeneral){this.uniformMargin=n;return;}if(side==='top'||side==='bottom'){if(this.marginLockX)this.verticalMargin=n;else this.pageMargins[side]=n;}else if(this.marginLockY)this.horizontalMargin=n;else this.pageMargins[side]=n;}
  setAlignReference(mode:'margins'|'elements',enabled:boolean):void{if(enabled)this.alignReference=mode;else if(this.alignReference===mode)this.alignReference=mode==='margins'?'elements':'margins';}
  get contentBounds() { const m=this.pageMargins; return {left:m.left,top:m.top,right:this.template.page.width-m.right,bottom:this.template.page.height-m.bottom}; }
  @HostListener('window:resize') onViewportResize():void{this.mobileViewportWidth=window.innerWidth;}
  private get effectiveZoom():number{if(this.isPrinting)return 1;if(this.mobileViewportWidth>700)return this.zoom;const fit=Math.min(1,(this.mobileViewportWidth-40)/this.template.page.width);return fit*(this.zoom/0.72);}
  get pageStyle(): Record<string, string> {
    return { width: `${this.template.page.width}px`, height: `${this.template.page.height}px`, transform: `scale(${this.effectiveZoom})` };
  }
  get safeAreaStyle():Record<string,string>{const b=this.contentBounds;return {left:`${b.left}px`,top:`${b.top}px`,width:`${b.right-b.left}px`,height:`${b.bottom-b.top}px`};}
  get wrapperStyle(): Record<string, string> {
    return { width: `${this.template.page.width * this.effectiveZoom}px`, height: `${this.template.page.height * this.effectiveZoom}px` };
  }
  ngOnInit(): void {
    const roleId = this.auth.getSession()?.roleId;
    this.isManager = roleId === 1 || roleId === 2;
    this.load();
    const companyId = Number(this.auth.getSession()?.companyId);
    this.companies.getActiveCompanies().subscribe({
      next: rows => {
        const company = rows.find(item => Number(item.id) === companyId);
        this.companyPreviewData=company??null;
        this.companyLogoUrl = this.companies.publicLogoUrl(company?.logoUrl);
      },
      error: () => { this.companyLogoUrl = null; }
    });
  }
  load(): void {
    this.loading = true;
    this.api.getCompanyDesigns().subscribe({
      next: designs => {
        this.companyDesigns = designs;
        const previouslySelected = designs.find(x => x.id === this.selectedDesignId);
        const active = previouslySelected ?? designs.find(x => this.documentType === '01' ? x.isActiveForInvoice : x.isActiveForReceipt);
        if (active) {
          this.selectedDesignId = active.id;
          this.designName = active.name;
          this.savedDesignName = active.name;
          this.designVersion = active.version;
          this.invoiceDesignJson = active.invoiceTemplateJson;
          this.receiptDesignJson = active.receiptTemplateJson;
          const json = this.documentType === '01' ? active.invoiceTemplateJson : active.receiptTemplateJson;
          this.applyLoadedTemplate(json);
          return;
        }
        this.selectedDesignId = 0;
        this.designName = '';
        this.savedDesignName = '';
        this.api.get(this.documentType).subscribe({
          next: result => { this.version = result.version; this.applyLoadedTemplate(result.templateJson); },
          error: () => { this.loading = false; this.toast.error('No se pudo cargar el diseño de impresión.'); }
        });
      },
      error: () => {
        this.api.get(this.documentType).subscribe({
          next: result => { this.version = result.version; this.applyLoadedTemplate(result.templateJson); },
          error: () => { this.loading = false; this.toast.error('No se pudo cargar el diseño de impresión.'); }
        });
      }
    });
  }
  private applyLoadedTemplate(json: string): void {
    try { this.template = JSON.parse(json) as PrintTemplate; this.template.page.margins ??= {top:24,right:24,bottom:24,left:24}; }
    catch { this.template = this.defaultTemplate(this.documentType); this.toast.error('La plantilla guardada no se pudo interpretar.'); }
    this.savedTemplateJson = JSON.stringify(this.template);
    this.history = []; this.future = []; this.selectedId = null; this.selectedIds = []; this.activePresetId = ''; this.loading = false;
  }
  openDesigns(): void {
    if (!this.designsModal) return;
    const ref = this.modalStandards.openTemplate(this.designsModal, 'selector', { width: '920px', maxWidth: 'calc(100vw - 24px)' });
    this.designsDialogRef = ref;
    ref.afterClosed().subscribe(() => { this.designsDialogRef = null; });
  }
  closeDesigns(): void { this.designsDialogRef?.close(); }
  selectCompanyDesign(design: CompanyDocumentDesign): void {
    if (this.hasUnsavedChanges) { this.toast.error('Guarda los cambios antes de cambiar de diseño.'); return; }
    this.selectedDesignId = design.id;
    this.designName = design.name;
    this.savedDesignName = design.name;
    this.designVersion = design.version;
    this.invoiceDesignJson = design.invoiceTemplateJson;
    this.receiptDesignJson = design.receiptTemplateJson;
    this.applyLoadedTemplate(this.documentType === '01' ? design.invoiceTemplateJson : design.receiptTemplateJson);
    this.api.setActiveCompanyDesign(design.id,this.documentType).subscribe({next:saved=>{this.companyDesigns=this.companyDesigns.map(x=>x.id===saved.id?saved:{...x,...(this.documentType==='01'?{isActiveForInvoice:false}:{isActiveForReceipt:false})});},error:err=>this.toast.error(String(err?.error?.error||'No se pudo actualizar el diseño activo.'))});
    this.closeDesigns();
  }
  createCompanyDesignDraft(): void {
    if(!this.isManager||this.companyDesigns.length>=4)return;
    this.selectedDesignId=0;this.designName='';this.savedDesignName='';this.designVersion=0;
    this.template=this.defaultTemplate(this.documentType);
    this.invoiceDesignJson=this.documentType==='01'?JSON.stringify(this.template):JSON.stringify(this.defaultTemplate('01'));
    this.receiptDesignJson=this.documentType==='03'?JSON.stringify(this.template):JSON.stringify(this.defaultTemplate('03'));
    this.savedTemplateJson='';this.history=[];this.future=[];this.selectedId=null;this.selectedIds=[];
    this.toast.success('Documento en blanco preparado. Escribe el nombre y confirma para continuar.');
  }
  confirmCompanyDesignName():void{
    if(!this.designName.trim()||this.designName.trim().length<2){this.toast.error('Escribe un nombre de al menos 2 caracteres.');return;}
    this.designName=this.designName.trim();this.savedDesignName='';this.savedTemplateJson='';this.toast.success('Nombre confirmado. Ahora puedes editar y guardar el diseño.');this.closeDesigns();
  }
  saveCompanyDesign(): void {
    if (!this.isManager || this.saving || this.loading) return;
    if (this.designName.trim().length < 2) { this.toast.error('Escribe un nombre para el diseño.'); return; }
    if (this.selectedDesignId === 0 && this.companyDesigns.length >= 4) {
      this.toast.error('La empresa ya tiene cuatro diseños.'); return;
    }
    if (this.documentType === '01') this.invoiceDesignJson = JSON.stringify(this.template);
    else this.receiptDesignJson = JSON.stringify(this.template);
    this.saving = true;
    this.api.saveCompanyDesign(this.selectedDesignId, {
      name: this.designName.trim(),
      invoiceTemplateJson: this.invoiceDesignJson || JSON.stringify(this.defaultTemplate('01')),
      receiptTemplateJson: this.receiptDesignJson || JSON.stringify(this.defaultTemplate('03')),
      expectedVersion: this.designVersion
    }).subscribe({
      next: saved => {
        this.companyDesigns = this.companyDesigns.filter(x => x.id !== saved.id).concat(saved).sort((a,b) => a.id-b.id);
        this.selectedDesignId = saved.id;
        this.designVersion = saved.version;
        this.savedDesignName = saved.name;
        this.invoiceDesignJson = saved.invoiceTemplateJson;
        this.receiptDesignJson = saved.receiptTemplateJson;
        this.savedTemplateJson = JSON.stringify(this.template);
        this.saving = false;
        this.toast.success('Diseño compartido guardado para toda la empresa.');
        this.closeDesigns();
      },
      error: err => { this.saving = false; this.toast.error(String(err?.error?.error || 'No se pudo guardar el diseño.')); }
    });
  }
  deleteCompanyDesign(): void {
    if (!this.isManager || !this.selectedDesignId) return;
    this.api.deleteCompanyDesign(this.selectedDesignId).subscribe({
      next: () => { this.companyDesigns = this.companyDesigns.filter(x => x.id !== this.selectedDesignId); this.selectedDesignId = 0; this.designName = ''; this.savedDesignName = ''; this.load(); this.toast.success('Diseño eliminado.'); },
      error: err => this.toast.error(String(err?.error?.error || 'No se pudo eliminar el diseño.'))
    });
  }
  setCompanyDesignActive(): void {
    if (!this.isManager || !this.selectedDesignId) return;
    this.api.setActiveCompanyDesign(this.selectedDesignId, this.documentType).subscribe({
      next: saved => {
        this.companyDesigns = this.companyDesigns.map(x => x.id === saved.id ? saved : {
          ...x, ...(this.documentType === '01' ? { isActiveForInvoice: false } : { isActiveForReceipt: false })
        });
        this.toast.success(`Diseño establecido para ${this.documentType === '01' ? 'facturas' : 'boletas'} de toda la empresa.`);
      },
      error: err => this.toast.error(String(err?.error?.error || 'No se pudo activar el diseño.'))
    });
  }
  onDesignImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.isManager) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      this.toast.error('Selecciona una imagen JPG, PNG o WEBP de máximo 10 MB.'); return;
    }
    this.analyzingImage = true;
    if(this.referenceObjectUrl)URL.revokeObjectURL(this.referenceObjectUrl);
    this.referenceObjectUrl=URL.createObjectURL(file);this.referenceImageUrl=this.referenceObjectUrl;this.referenceImageName=file.name;this.showReference=true;
    this.api.analyzeDesignImage(file, this.documentType).subscribe({
      next: result => {
        try {
          const parsed = JSON.parse(result.templateJson) as PrintTemplate;
          if (!parsed.page || !Array.isArray(parsed.elements) || parsed.elements.length === 0) throw new Error('invalid');
          // Replace the current composition atomically; do not append AI elements to the loaded preset.
          const normalizedElements=this.groupRecognizedChildren(parsed.elements);
          this.template = {
            page: { width: 794, height: 1123, unit: 'px', format: 'A4', margins: parsed.page.margins ?? {top:24,right:24,bottom:24,left:24} },
            elements: normalizedElements
          };
          this.savedTemplateJson = '';
          this.history = [];
          this.future = [];
          this.selectedId = null; this.selectedIds=[];
          this.activePresetId = '';
          this.guides = [];
          this.drag = undefined;
          this.analyzingImage = false;
          this.closeDesigns();
          this.toast.success('Diseño reconocido y aplicado. Revisa la vista A4 y pulsa “Guardar diseño” para conservarlo.');
        } catch {
          this.analyzingImage = false;
          this.toast.error('Gemini devolvió una composición que no se puede utilizar. Prueba con una imagen completa, bien iluminada y sin perspectiva.');
        }
      },
      error: err => {
        this.analyzingImage = false;
        const message = String(err?.error?.error || 'No se pudo reconocer la imagen.');
        this.toast.error(message);
      }
    });
  }
  private groupRecognizedChildren(elements:PrintElement[]):PrintElement[]{const remaining=elements.map(item=>structuredClone(item));for(const container of remaining.filter(item=>item.type==='container')){container.children??=[];const inside=remaining.filter(item=>item.id!==container.id&&item.type!=='container'&&['text','field','image','line'].includes(item.type)&&item.x>=container.x&&item.y>=container.y&&item.x+item.width<=container.x+container.width&&item.y+item.height<=container.y+container.height);for(const item of inside){const exists=container.children.some(child=>child.type===item.type&&((child.type==='text'&&!!item.text&&child.text===item.text)||(child.type==='field'&&!!item.field&&child.field===item.field)||(child.type==='image'&&!!item.imageUrl&&child.imageUrl===item.imageUrl)));if(!exists)container.children.push({...item,id:'child-'+item.id,x:item.x-container.x,y:item.y-container.y});const i=remaining.findIndex(x=>x.id===item.id);if(i>=0)remaining.splice(i,1);}}return remaining;}
  changeType(value: string): void {
    if (value !== '01' && value !== '03') return;
    if (this.hasUnsavedChanges) { this.toast.error('Guarda los cambios de esta plantilla antes de cambiar de documento.'); return; }
    this.documentType = value;
    this.load();
  }
  save(): void { if(!this.isManager||this.loading||this.saving||!this.hasUnsavedChanges)return;this.saveCompanyDesign(); }
  addElement(type: PrintElement['type']): void {
    this.commitHistory();
    const id = `element-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const element: PrintElement = { id, type, name: type==='grid'?'Tabla vacía':type==='container'?'Contenedor':type==='field'?'Campo dinámico':type==='text'?'Texto':type==='table'?'Tabla de productos':type==='image'?'Imagen':type==='qr'?'Código QR':'Línea', x: 80, y: 320 + this.template.elements.length * 12,
      width: type === 'line' ? 500 : type === 'qr' ? 100 : type === 'grid' ? 360 : type === 'container' ? 320 : 260, height: type === 'line' ? 2 : type === 'qr' ? 100 : type === 'table' ? 180 : type === 'grid' ? 150 : type === 'container' ? 180 : 32,
      text: type === 'text' ? 'Nuevo texto' : type === 'table' ? 'Detalle de productos' : undefined,
      field: type === 'field' ? 'documentNumber' : undefined, fontSize: 12, align: 'left', color: '#202938',
      ...(type === 'image' ? { useCompanyLogo: true } : {}),
      ...(type === 'line' ? { lineStyle: 'solid' as const } : {}),
      ...(type === 'table' ? { tableStyle: 'classic' as const, tableColumns: ['description','quantity','unit','unitPrice','total'] } : {}),
      ...(type === 'grid' ? { cells: Array.from({length:3},()=>Array.from({length:3},()=>'')), borderColor:'#9aa4b2', borderWidth:1, borderStyle:'solid' as const, padding:6 } : {}),
      ...(type === 'container' ? { children: [], background:'#f7f9fb', borderColor:'#cbd5e1', borderWidth:1, borderRadius:8, borderStyle:'solid' as const, padding:12, rowGap:8 } : {}) };
    this.template.elements = [...this.template.elements, element];
    this.selectedId = id; this.selectedIds = [id];
  }
  select(element: PrintElement): void { this.blurGridCellEditor();this.activeGridCell=null;this.childSelectedIds=[];this.selectedId = element.id; if(this.selectedIds.length<=1 || !this.selectedIds.includes(element.id))this.selectedIds=[element.id]; }
  moveLayer(item:PrintElement,direction:'up'|'down'|'front'|'back'):void { const index=this.template.elements.findIndex(x=>x.id===item.id);if(index<0)return;this.commitHistory();const target=direction==='front'?this.template.elements.length-1:direction==='back'?0:direction==='up'?Math.min(this.template.elements.length-1,index+1):Math.max(0,index-1);if(target===index)return;this.template.elements.splice(index,1);this.template.elements.splice(target,0,item); }
  toggleLayerLock(item:PrintElement):void { this.commitHistory();item.locked=!item.locked; }
  toggleLayerVisibility(item:PrintElement):void { this.commitHistory();item.hidden=!item.hidden;if(item.hidden&&this.selectedIds.includes(item.id))this.deselect(); }
  deselect(): void { this.blurGridCellEditor();this.selectedId = null; this.selectedIds = []; this.childSelectedIds=[];this.childGuides=[]; this.activeGridCell=null; this.marquee = null; }
  onGridCellBlur(event:FocusEvent,id:string,row:number,col:number):void{const next=event.relatedTarget as HTMLElement|null;if(next?.closest('.properties,.editable-grid'))return;if(this.activeGridCell?.id===id&&this.activeGridCell.row===row&&this.activeGridCell.col===col)this.activeGridCell=null;}
  private blurGridCellEditor():void{const active=document.activeElement as HTMLElement|null;if(active?.closest('.editable-grid'))active.blur();}
  startCanvasPointer(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('.design-element')) return;
    this.blurGridCellEditor();event.preventDefault(); this.deselect();
    const area=(event.currentTarget as HTMLElement).closest('.canvas-area') as HTMLElement|null;
    if(area&&this.zoom>0.72){this.canvasPan={x:event.clientX,y:event.clientY,scrollLeft:area.scrollLeft,scrollTop:area.scrollTop,area};area.classList.add('is-panning');(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);return;}
    const rect=this.canvas?.nativeElement.getBoundingClientRect(); if(!rect)return;
    const scale=rect.width/this.template.page.width || this.zoom;
    const x=Math.max(0,Math.min(this.template.page.width,(event.clientX-rect.left)/scale));
    const y=Math.max(0,Math.min(this.template.page.height,(event.clientY-rect.top)/scale));
    const target=event.currentTarget as HTMLElement;
    this.pendingMarquee={x,y,pointerId:event.pointerId,target};
    if(this.pendingMarqueeTimer)clearTimeout(this.pendingMarqueeTimer);
    this.pendingMarqueeTimer=setTimeout(()=>{
      const pending=this.pendingMarquee;if(!pending)return;
      this.marquee={startX:pending.x,startY:pending.y,x:pending.x,y:pending.y,width:0,height:0};
      this.marqueePulse={x:pending.x,y:pending.y};
      pending.target.setPointerCapture?.(pending.pointerId);
      this.pendingMarquee=undefined;this.pendingMarqueeTimer=undefined;
    },400);
  }
  startReferencePan(event:PointerEvent):void{if(event.button!==0)return;event.preventDefault();const viewport=event.currentTarget as HTMLElement;this.referencePan={x:event.clientX,y:event.clientY,scrollLeft:viewport.scrollLeft,scrollTop:viewport.scrollTop};viewport.setPointerCapture?.(event.pointerId);viewport.classList.add('is-panning');}
  moveReferencePan(event:PointerEvent):void{if(!this.referencePan)return;const viewport=event.currentTarget as HTMLElement;viewport.scrollLeft=this.referencePan.scrollLeft-(event.clientX-this.referencePan.x);viewport.scrollTop=this.referencePan.scrollTop-(event.clientY-this.referencePan.y);}
  endReferencePan():void{const viewport=document.querySelector('.reference-image-viewport.is-panning');viewport?.classList.remove('is-panning');this.referencePan=undefined;}
  fitSelectedToContent():void{const item=this.selected;if(!item)return;let target:string|null=null;if(item.type==='text')target=item.text??'';else if(item.type==='field')target=[item.label??'',this.displayField(item.field)].filter(Boolean).join(' ');if(target!==null){const font=Math.max(6,item.fontSize??12),lines=String(target).split(/\\r?\\n/),width=Math.max(24,Math.ceil(Math.max(...lines.map(x=>x.length),1)*font*.58)+8),height=Math.max(16,Math.ceil(lines.length*font*(item.lineHeight??1.25))+6);this.commitHistory();item.width=width;item.height=height;return;}this.toast.error('El ajuste automático solo está disponible para texto y campos dinámicos.');}
  copyElementProperties():void{const item=this.selected;if(!item)return;this.clipboardElement=structuredClone(item);this.toast.success('Propiedades copiadas.');}
  pasteElementProperties():void{const source=this.clipboardElement,target=this.selected;if(!source||!target)return;if(source.type!==target.type){this.toast.error('Solo puedes pegar propiedades entre elementos del mismo tipo.');return;}this.commitHistory();const excluded=new Set(['id','name','x','y','width','height','children','cells','imageUrl','useCompanyLogo','field','text']);for(const key of Object.keys(source) as (keyof PrintElement)[]){if(!excluded.has(String(key))) (target as any)[key]=(source as any)[key];}this.toast.success('Propiedades aplicadas al elemento.');}
  onReferenceImageSelected(event: Event): void {
    const input=event.target as HTMLInputElement; const file=input.files?.[0]; input.value='';
    if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024){this.toast.error('Selecciona JPG, PNG o WEBP de máximo 10 MB.');return;}
    if(this.referenceObjectUrl)URL.revokeObjectURL(this.referenceObjectUrl);
    this.referenceObjectUrl=URL.createObjectURL(file); this.referenceImageUrl=this.referenceObjectUrl; this.referenceImageName=file.name; this.showReference=true;
  }
  clearReferenceImage(): void { if(this.referenceObjectUrl)URL.revokeObjectURL(this.referenceObjectUrl); this.referenceObjectUrl=null; this.referenceImageUrl=null; this.referenceImageName=''; }
  private addContainerChild(item:PrintElement,type:'text'|'field'|'image'|'line'):void{if(item.type!=='container')return;item.children??=[];if(item.children.length>=50){this.toast.error('El contenedor alcanzó el límite de 50 elementos.');return;}this.commitHistory();const n=item.children.length,offset=(n%8)*10;const child:any={id:`child-${Date.now()}-${n}`,type,x:Math.max(0,Math.min(item.width-40,16+offset)),y:Math.max(0,Math.min(item.height-30,16+offset)),width:Math.max(24,Math.min(item.width-32,type==='image'?112:Math.min(220,item.width-32))),height:type==='image'?72:type==='line'?2:28,...(type==='text'?{text:'Nuevo texto',fontSize:12,align:'left',color:'#202938'}:{}),...(type==='field'?{field:'customerName',fontSize:12,align:'left',color:'#202938'}:{}),...(type==='image'?{objectFit:'contain'}:{}),...(type==='line'?{lineStyle:'solid',color:'#9aa4b2'}:{})};item.children.push(child);}
  addContainerText(item:PrintElement):void{this.addContainerChild(item,'text');} addContainerField(item:PrintElement):void{this.addContainerChild(item,'field');} addContainerImage(item:PrintElement):void{this.addContainerChild(item,'image');} addContainerLine(item:PrintElement):void{this.addContainerChild(item,'line');}
  startContainerChildDrag(event:PointerEvent,parent:PrintElement,child:any):void{if((event.target as HTMLElement).closest('input,button,textarea,select'))return;event.preventDefault();event.stopPropagation();this.commitHistory();if(this.selectedId!==parent.id)this.childSelectedIds=[];this.selectedId=parent.id;this.selectedIds=[];this.activeGridCell=null;this.childGuides=[];if(event.ctrlKey||event.metaKey||event.shiftKey){this.childSelectedIds=this.childSelectedIds.includes(child.id)?this.childSelectedIds.filter(id=>id!==child.id):[...this.childSelectedIds,child.id];}else if(!this.childSelectedIds.includes(child.id))this.childSelectedIds=[child.id];const rect=this.canvas?.nativeElement.getBoundingClientRect(),scale=(rect?rect.width/this.template.page.width:this.zoom)||this.zoom;this.childDrag={parentId:parent.id,childId:child.id,pointerX:event.clientX,pointerY:event.clientY,originX:child.x,originY:child.y,scale};this.childGroupOrigins=this.childSelectedIds.map(id=>{const selected=parent.children?.find(x=>x.id===id);return selected?{id,x:selected.x,y:selected.y}:null;}).filter((x):x is {id:string;x:number;y:number}=>!!x);if(!this.childGroupOrigins.length)this.childGroupOrigins=[{id:child.id,x:child.x,y:child.y}];(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);}
  resizeContainerChild(event:PointerEvent,parent:PrintElement,child:any,handle='se'):void{event.preventDefault();event.stopPropagation();this.commitHistory();this.selectedId=parent.id;this.selectedIds=[];this.childSelectedIds=[child.id];this.childGuides=[];const rect=this.canvas?.nativeElement.getBoundingClientRect(),scale=(rect?rect.width/this.template.page.width:this.zoom)||this.zoom;this.childDrag={parentId:parent.id,childId:child.id,pointerX:event.clientX,pointerY:event.clientY,originX:child.x,originY:child.y,originWidth:child.width,originHeight:child.height,originChildX:child.x,originChildY:child.y,scale,mode:'resize',handle};(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);}
  removeContainerChild(item:PrintElement,childId:string):void{if(item.type!=='container')return;this.commitHistory();item.children=(item.children??[]).filter(child=>child.id!==childId);}
  private clampContainerChildren(item:PrintElement):void { if(item.type!=='container')return;for(const child of item.children??[]){child.x=Math.max(0,Math.min(item.width-2,child.x));child.y=Math.max(0,Math.min(item.height-2,child.y));child.width=Math.max(2,Math.min(child.width,item.width-child.x));child.height=Math.max(2,Math.min(child.height,item.height-child.y));} }
  private snapContainerChild(parent:PrintElement,child:any,x:number,y:number):{x:number;y:number;guides:{axis:'x'|'y';position:number}[]}{const threshold=5,targets=(parent.children??[]).filter(x=>x.id!==child.id),gx:number[]=[],gy:number[]=[];const xEdges=[x,x+child.width/2,x+child.width],yEdges=[y,y+child.height/2,y+child.height];for(const other of targets){gx.push(other.x,other.x+other.width/2,other.x+other.width);gy.push(other.y,other.y+other.height/2,other.y+other.height);}gx.push(0,parent.width/2,parent.width);gy.push(0,parent.height/2,parent.height);let bestX:{delta:number;position:number}|null=null,bestY:{delta:number;position:number}|null=null;for(const edge of xEdges)for(const target of gx){const delta=target-edge;if(Math.abs(delta)<=threshold&&(!bestX||Math.abs(delta)<Math.abs(bestX.delta)))bestX={delta,position:target};}for(const edge of yEdges)for(const target of gy){const delta=target-edge;if(Math.abs(delta)<=threshold&&(!bestY||Math.abs(delta)<Math.abs(bestY.delta)))bestY={delta,position:target};}if(bestX)x+=bestX.delta;if(bestY)y+=bestY.delta;const guides:{axis:'x'|'y';position:number}[]=[];if(bestX)guides.push({axis:'x',position:bestX.position});if(bestY)guides.push({axis:'y',position:bestY.position});return{x,y,guides};}
  alignContainerChildren(mode:'left'|'center'|'right'|'top'|'middle'|'bottom'):void{const parent=this.selected;if(!parent||parent.type!=='container'||this.childSelectedIds.length<2)return;const children=(parent.children??[]).filter(x=>this.childSelectedIds.includes(x.id));if(children.length<2)return;this.commitHistory();const bounds={left:0,top:0,right:parent.width,bottom:parent.height};for(const child of children){if(mode==='left')child.x=bounds.left;if(mode==='right')child.x=bounds.right-child.width;if(mode==='center')child.x=(bounds.right-child.width)/2;if(mode==='top')child.y=bounds.top;if(mode==='bottom')child.y=bounds.bottom-child.height;if(mode==='middle')child.y=(bounds.bottom-child.height)/2;}}
  distributeContainerChildren(mode:'horizontal'|'vertical'):void{const parent=this.selected;if(!parent||parent.type!=='container'||this.childSelectedIds.length<3)return;const horizontal=mode==='horizontal',children=(parent.children??[]).filter(x=>this.childSelectedIds.includes(x.id)).sort((a,b)=>(horizontal?a.x-b.x:a.y-b.y));const first=children[0],last=children[children.length-1],start=horizontal?first.x+first.width:first.y+first.height,end=horizontal?last.x:last.y,total=children.slice(1,-1).reduce((n,x)=>n+(horizontal?x.width:x.height),0),gap=(end-start-total)/(children.length-1);if(gap<0){this.toast.error('Los elementos internos no caben entre los extremos.');return;}this.commitHistory();let cursor=start;for(const child of children.slice(1,-1)){if(horizontal)child.x=cursor;else child.y=cursor;cursor+=(horizontal?child.width:child.height)+gap;}}
  addGridRow(item: PrintElement): void { if(item.type!=='grid')return; if((item.cells?.length??0)>=30||item.y+item.height+32>this.template.page.height){this.toast.error('La tabla alcanzó el límite de filas o de espacio disponible.');return;} this.commitHistory(); const cols=item.cells?.[0]?.length??3; item.cells=[...(item.cells??[]),Array.from({length:cols},()=> '')]; item.height+=32; }
  addGridColumn(item: PrintElement): void { if(item.type!=='grid')return; if((item.cells?.[0]?.length??0)>=20||item.x+item.width+90>this.template.page.width){this.toast.error('La tabla alcanzó el límite de columnas o de espacio disponible.');return;} this.commitHistory(); item.cells=(item.cells??[]).map(row=>[...row,'']); item.width+=90; }
  removeGridRow(item: PrintElement): void { if(item.type!=='grid'||(item.cells?.length??0)<=1)return; this.commitHistory(); item.cells=item.cells!.slice(0,-1); item.height=Math.max(40,item.height-32); }
  removeGridColumn(item: PrintElement): void { if(item.type!=='grid'||(item.cells?.[0]?.length??0)<=1)return; this.commitHistory(); item.cells=item.cells!.map(row=>row.slice(0,-1)); item.width=Math.max(60,item.width-90); }
  gridRows(item: PrintElement): string[][] { return item.cells ?? (item.cells=[['','',''],['','',''],['','','']]); }
  trackByIndex(index:number):number{return index;}
  setGridCell(item:PrintElement,row:number,col:number,value:string):void { if(item.type!=='grid')return; item.cells??=[];item.cells[row]??=[];item.cells[row][col]=value; }
  selectGridCell(item:PrintElement,row:number,col:number):void { this.selectedId=item.id;this.selectedIds=[item.id];this.childSelectedIds=[];this.childGuides=[];this.activeGridCell={id:item.id,row,col}; }
  setActiveGridCellAlign(align:'left'|'center'|'right'):void { const active=this.activeGridCell;const item=this.template.elements.find(x=>x.id===active?.id);if(!item||item.type!=='grid'||!active)return;this.commitHistory();this.alignGridCell(item,active.row,active.col,align); }
  gridCellStyle(item:PrintElement,row:number,col:number):Record<string,string>{const borders=item.cellBorders?.[row]?.[col]??{top:true,right:true,bottom:true,left:true};const width=`${item.borderWidth??1}px`;const color=item.borderColor||'#9aa4b2';const side=(enabled:boolean)=>enabled&&Number(item.borderWidth??1)>0?`${width} solid ${color}`:'none';const rows=this.gridRows(item);const lastRow=Math.max(0,rows.length-1);const lastCol=Math.max(0,(rows[row]?.length??1)-1);const radius=Math.max(0,Number(item.borderRadius??0));const corner=(condition:boolean)=>condition&&radius>0?`${radius}px`:'0';return {'border-top':row===0?side(borders.top):'none','border-right':side(borders.right),'border-bottom':side(borders.bottom),'border-left':col===0?side(borders.left):'none','border-top-left-radius':corner(row===0&&col===0),'border-top-right-radius':corner(row===0&&col===lastCol),'border-bottom-right-radius':corner(row===lastRow&&col===lastCol),'border-bottom-left-radius':corner(row===lastRow&&col===0),'background-clip':'padding-box','padding':`${item.cellPadding??6}px`,'vertical-align':item.cellVerticalAlignments?.[row]?.[col]??'middle'};}
  toggleActiveGridCellBorder(side:'top'|'right'|'bottom'|'left'):void{const active=this.activeGridCell;const item=this.template.elements.find(x=>x.id===active?.id);if(!item||item.type!=='grid'||!active)return;this.commitHistory();item.cellBorders??=[];item.cellBorders[active.row]??=[];item.cellBorders[active.row][active.col]??={top:true,right:true,bottom:true,left:true};const current=item.cellBorders[active.row][active.col],enabled=!(current[side]??true);current[side]=enabled;const neighbors:{top:[number,number,'bottom'];right:[number,number,'left'];bottom:[number,number,'top'];left:[number,number,'right']}={top:[active.row-1,active.col,'bottom'],right:[active.row,active.col+1,'left'],bottom:[active.row+1,active.col,'top'],left:[active.row,active.col-1,'right']};const [row,col,opposite]=neighbors[side],rows=item.cells?.length??0,cols=item.cells?.[0]?.length??0;if(row>=0&&col>=0&&row<rows&&col<cols){item.cellBorders[row]??=[];item.cellBorders[row][col]??={top:true,right:true,bottom:true,left:true};item.cellBorders[row][col]![opposite]=enabled;}}
  isActiveGridCellBorder(side:'top'|'right'|'bottom'|'left'):boolean{const active=this.activeGridCell;const item=this.template.elements.find(x=>x.id===active?.id);if(!item||item.type!=='grid'||!active)return false;return item.cellBorders?.[active.row]?.[active.col]?.[side]??true;}
  setActiveGridCellVerticalAlign(value:'top'|'middle'|'bottom'):void{const active=this.activeGridCell;const item=this.template.elements.find(x=>x.id===active?.id);if(!item||item.type!=='grid'||!active)return;this.commitHistory();item.cellVerticalAlignments??=[];item.cellVerticalAlignments[active.row]??=[];item.cellVerticalAlignments[active.row][active.col]=value;}
  gridColumns(item: PrintElement): number[] { return Array.from({length:item.cells?.[0]?.length??3},(_,i)=>i); }
  alignGridCell(item: PrintElement,row:number,col:number,align:'left'|'center'|'right'): void { item.cellAlignments??=[]; item.cellAlignments[row]??=[]; item.cellAlignments[row][col]=align; }
  distributeBetweenExtremes(mode:'horizontal'|'vertical'):void{const items=this.selectedElements;if(items.length<3)return;if(items.some(x=>x.locked)){this.toast.error('Desbloquea los elementos antes de distribuirlos.');return;}const horizontal=mode==='horizontal',sorted=[...items].sort((a,b)=>(horizontal?a.x-b.x:a.y-b.y)),first=sorted[0],last=sorted[sorted.length-1],start=horizontal?first.x+first.width:first.y+first.height,end=horizontal?last.x:last.y,total=sorted.slice(1,-1).reduce((n,x)=>n+(horizontal?x.width:x.height),0),gap=(end-start-total)/(sorted.length-1);if(gap<0){this.toast.error('Los elementos intermedios no caben entre los extremos.');return;}this.commitHistory();let cursor=start;for(const item of sorted.slice(1,-1)){if(horizontal)item.x=cursor;else item.y=cursor;cursor+=(horizontal?item.width:item.height)+gap;}}
  distribute(mode:'horizontal'|'vertical'): void {
    const items=this.selectedElements; if(items.length<3)return;
    if(items.some(item=>item.locked)){this.toast.error('Desbloquea los elementos antes de distribuirlos.');return;}
    this.commitHistory(); const horizontal=mode==='horizontal'; const sorted=[...items].sort((a,b)=>(horizontal?a.x-b.x:a.y-b.y));
    const bounds=this.contentBounds; const start=horizontal?bounds.left:bounds.top; const end=horizontal?bounds.right:bounds.bottom;
    const total=sorted.reduce((sum,item)=>sum+(horizontal?item.width:item.height),0); const gap=(end-start-total)/(sorted.length-1);
    if(gap<0){this.toast.error('Los elementos seleccionados no caben dentro de los márgenes configurados.');return;}
    let cursor=start; for(const item of sorted){if(horizontal)item.x=cursor;else item.y=cursor;cursor+=(horizontal?item.width:item.height)+gap;}
    // Keep the distribution inside the configured content area.
    const min=horizontal?bounds.left:bounds.top,max=horizontal?bounds.right:bounds.bottom;
    const low=horizontal?Math.min(...sorted.map(x=>x.x)):Math.min(...sorted.map(x=>x.y));
    const high=horizontal?Math.max(...sorted.map(x=>x.x+x.width)):Math.max(...sorted.map(x=>x.y+x.height));
    const shift=low<min?min-low:high>max?max-high:0;
    for(const item of sorted){if(horizontal)item.x+=shift;else item.y+=shift;}
  }
  alignSelection(mode:'left'|'center'|'right'|'top'|'middle'|'bottom'): void {
    const items=this.selectedElements;if(!items.length)return;if(items.some(item=>item.locked)){this.toast.error('Desbloquea los elementos antes de alinearlos.');return;}this.commitHistory();const b=this.contentBounds;
    const group={left:Math.min(...items.map(x=>x.x)),right:Math.max(...items.map(x=>x.x+x.width)),top:Math.min(...items.map(x=>x.y)),bottom:Math.max(...items.map(x=>x.y+x.height))};
    for(const item of items){const t=this.alignReference==='margins'?b:group;if(mode==='left')item.x=t.left;if(mode==='right')item.x=t.right-item.width;if(mode==='center')item.x=(t.left+t.right-item.width)/2;if(mode==='top')item.y=t.top;if(mode==='bottom')item.y=t.bottom-item.height;if(mode==='middle')item.y=(t.top+t.bottom-item.height)/2;}
  }
  removeSelected():void{const ids=this.selectedIds.length?this.selectedIds:(this.selectedId?[this.selectedId]:[]);if(!ids.length)return;const chosen=this.template.elements.filter(x=>ids.includes(x.id));if(chosen.some(x=>x.locked)){this.toast.error('Desbloquea los elementos bloqueados antes de eliminar la selección.');return;}const remaining=this.template.elements.filter(x=>!ids.includes(x.id)),required=['issuerName','issuerRuc','documentNumber','issueDate','total'];if((chosen.some(x=>x.type==='table')&&!remaining.some(x=>x.type==='table'))||(chosen.some(x=>x.type==='qr')&&!remaining.some(x=>x.type==='qr'))||chosen.some(x=>x.type==='field'&&required.includes(x.field??'')&&!remaining.some(y=>y.type==='field'&&y.field===x.field))){this.toast.error('La selección eliminaría la última tabla, el último QR o un campo tributario obligatorio.');return;}this.commitHistory();this.template.elements=remaining;this.deselect();}
  duplicateSelected(): void {
    const item = this.selected;
    if (!item) return;
    if(item.locked){this.toast.error('Desbloquea el elemento antes de duplicarlo.');return;}
    this.commitHistory();
    const copy = { ...item, id: `element-${Date.now()}`, name: `${item.name || item.type} (copia)`, locked:false, x: Math.min(item.x + 18, 794 - item.width), y: Math.min(item.y + 18, 1123 - item.height) };
    this.template.elements = [...this.template.elements, copy]; this.selectedId = copy.id;
  }
  align(mode: 'left'|'center'|'right'|'top'|'middle'|'bottom'): void {
    const item = this.selected; if (!item) return;
    if(item.locked){this.toast.error('Desbloquea el elemento antes de alinearlo.');return;}
    this.commitHistory();
    const bounds=this.contentBounds;
    if (mode === 'left') item.x = bounds.left;
    if (mode === 'center') item.x = (bounds.left + bounds.right - item.width) / 2;
    if (mode === 'right') item.x = bounds.right - item.width;
    if (mode === 'top') item.y = bounds.top;
    if (mode === 'middle') item.y = (bounds.top + bounds.bottom - item.height) / 2;
    if (mode === 'bottom') item.y = bounds.bottom - item.height;
    this.guides = [];
  }
  startDrag(event: PointerEvent, item: PrintElement): void {
    if(item.locked){this.select(item);return;}
    if ((event.target as HTMLElement).closest('input,button,select,textarea')) return;
    this.childSelectedIds=[];
    if(item.type!=='grid'||!(event.target as HTMLElement).closest('.editable-grid input'))this.activeGridCell=null;
    event.preventDefault(); event.stopPropagation(); this.commitHistory();
    if(!this.selectedIds.includes(item.id)){this.selectedIds=[item.id];this.selectedId=item.id;}
    else this.selectedId=item.id;
    this.groupDragOrigins=this.selectedElements.filter(x=>!x.locked).map(x=>({id:x.id,x:x.x,y:x.y}));
    const rect = this.canvas?.nativeElement.getBoundingClientRect();
    const scale = rect ? rect.width / this.template.page.width : this.zoom;
    this.drag = { id: item.id, pointerX: event.clientX, pointerY: event.clientY, originX: item.x, originY: item.y, originWidth: item.width, originHeight: item.height, mode: 'move' };
    this.dragScale = scale || this.zoom;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  private dragScale = 1;
  startResize(event: PointerEvent, item: PrintElement, handle: string): void {
    if(item.locked)return;
    event.preventDefault(); event.stopPropagation(); this.commitHistory(); this.select(item);
    const rect = this.canvas?.nativeElement.getBoundingClientRect();
    this.dragScale = (rect ? rect.width / this.template.page.width : this.zoom) || this.zoom;
    this.drag = { id: item.id, pointerX: event.clientX, pointerY: event.clientY, originX: item.x, originY: item.y,
      originWidth: item.width, originHeight: item.height, mode: 'resize', handle };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  @HostListener('document:pointermove', ['$event'])
  moveDrag(event: PointerEvent): void {
    if(this.canvasPan){this.canvasPan.area.scrollLeft=this.canvasPan.scrollLeft-(event.clientX-this.canvasPan.x);this.canvasPan.area.scrollTop=this.canvasPan.scrollTop-(event.clientY-this.canvasPan.y);return;}
    if(this.childDrag){const parent=this.template.elements.find(x=>x.id===this.childDrag!.parentId),child=parent?.children?.find(x=>x.id===this.childDrag!.childId);if(child&&parent){const dx=(event.clientX-this.childDrag.pointerX)/this.childDrag.scale,dy=(event.clientY-this.childDrag.pointerY)/this.childDrag.scale;if(this.childDrag.mode==='resize'){const handle=this.childDrag.handle??'se',minW=12,minH=child.type==='line'?2:12;let x=this.childDrag.originChildX??child.x,y=this.childDrag.originChildY??child.y,w=this.childDrag.originWidth??child.width,h=this.childDrag.originHeight??child.height;if(handle.includes('e'))w=Math.max(minW,Math.min(parent.width-x,w+dx));if(handle.includes('s'))h=Math.max(minH,Math.min(parent.height-y,h+dy));if(handle.includes('w')){const right=x+w,nx=Math.max(0,Math.min(right-minW,x+dx));w=right-nx;x=nx;}if(handle.includes('n')){const bottom=y+h,ny=Math.max(0,Math.min(bottom-minH,y+dy));h=bottom-ny;y=ny;}child.x=x;child.y=y;child.width=w;child.height=h;}else{for(const origin of this.childGroupOrigins){const target=parent.children?.find(x=>x.id===origin.id);if(target){let x=Math.max(0,Math.min(parent.width-target.width,origin.x+dx)),y=Math.max(0,Math.min(parent.height-target.height,origin.y+dy));if(this.childGroupOrigins.length===1){const snap=this.snapContainerChild(parent,target,x,y);x=snap.x;y=snap.y;this.childGuides=snap.guides;this.guides=[];}target.x=x;target.y=y;}}}}return;}
    if(this.marquee){const canvasElement=this.canvas?.nativeElement;if(!canvasElement)return;let rect=canvasElement.getBoundingClientRect();const area=canvasElement.closest('.canvas-area') as HTMLElement|null,edge=44,speed=18;if(area){const r=area.getBoundingClientRect();if(event.clientY>r.bottom-edge)area.scrollTop+=speed;else if(event.clientY<r.top+edge)area.scrollTop-=speed;if(event.clientX>r.right-edge)area.scrollLeft+=speed;else if(event.clientX<r.left+edge)area.scrollLeft-=speed;rect=canvasElement.getBoundingClientRect();}const scale=rect.width/this.template.page.width||this.zoom,x=Math.max(0,Math.min(this.template.page.width,(event.clientX-rect.left)/scale)),y=Math.max(0,Math.min(this.template.page.height,(event.clientY-rect.top)/scale));this.marquee={...this.marquee,x:Math.min(x,this.marquee.startX),y:Math.min(y,this.marquee.startY),width:Math.abs(x-this.marquee.startX),height:Math.abs(y-this.marquee.startY)};this.marqueePulse={x,y};const box=this.marquee;this.selectedIds=this.template.elements.filter(e=>!e.hidden&&!e.locked&&e.x<box.x+box.width&&e.x+e.width>box.x&&e.y<box.y+box.height&&e.y+e.height>box.y).map(e=>e.id);this.selectedId=this.selectedIds.length===1?this.selectedIds[0]:null;return;}
    if (!this.drag) return;
    const item = this.template.elements.find(x => x.id === this.drag!.id); if (!item) return;
    const dx = (event.clientX - this.drag.pointerX) / this.dragScale;
    const dy = (event.clientY - this.drag.pointerY) / this.dragScale;
    if (this.drag.mode === 'resize') {
      const handle = this.drag.handle ?? 'se';
      const minWidth = 18;
      const minHeight = item.type === 'line' ? 2 : 12;
      const maxQrSize = item.type === 'qr' ? 227 : Number.POSITIVE_INFINITY;
      const right = this.drag.originX + this.drag.originWidth;
      const bottom = this.drag.originY + this.drag.originHeight;
      let x = this.drag.originX, y = this.drag.originY;
      let width = this.drag.originWidth, height = this.drag.originHeight;
      if (handle.includes('e')) width = Math.max(minWidth, Math.min(Math.min(maxQrSize, this.template.page.width - x), this.drag.originWidth + dx));
      if (handle.includes('w')) {
        width = Math.max(minWidth, Math.min(Math.min(maxQrSize, right), this.drag.originWidth - dx));
        x = right - width;
      }
      if (handle.includes('s')) height = Math.max(minHeight, Math.min(Math.min(maxQrSize, this.template.page.height - y), this.drag.originHeight + dy));
      if (handle.includes('n')) {
        height = Math.max(minHeight, Math.min(Math.min(maxQrSize, bottom), this.drag.originHeight - dy));
        y = bottom - height;
      }
      item.x = x; item.y = y; item.width = width; item.height = height;
      if(item.type==='container')this.clampContainerChildren(item);
      this.guides = [];
      return;
    }
    if(this.groupDragOrigins.length>1){for(const origin of this.groupDragOrigins){const target=this.template.elements.find(x=>x.id===origin.id);if(target){target.x=Math.max(0,Math.min(this.template.page.width-target.width,origin.x+dx));target.y=Math.max(0,Math.min(this.template.page.height-target.height,origin.y+dy));}}return;}
    let x = this.drag.originX + dx;
    let y = this.drag.originY + dy;
    const snap = this.snapPosition(item, x, y);
    x = snap.x; y = snap.y; this.guides = snap.guides;
    item.x = Math.max(0, Math.min(this.template.page.width - item.width, x));
    item.y = Math.max(0, Math.min(this.template.page.height - item.height, y));
  }
  @HostListener('document:pointerup')
  endDrag():void{if(this.canvasPan){this.canvasPan.area.classList.remove('is-panning');this.canvasPan=undefined;}if(this.pendingMarqueeTimer)clearTimeout(this.pendingMarqueeTimer);this.pendingMarqueeTimer=undefined;this.pendingMarquee=undefined;this.drag=undefined;this.childDrag=undefined;this.childGroupOrigins=[];this.childGuides=[];this.groupDragOrigins=[];this.marquee=null;this.marqueePulse=null;this.guides=[];}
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
  @HostListener('focusin', ['$event'])
  capturePropertyEdit(event: FocusEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.properties input,.properties textarea,.properties app-ui-select,.editable-grid input')) this.commitHistory();
  }
  @HostListener('document:keydown', ['$event'])
  handleKeyboardShortcuts(event: KeyboardEvent): void {
    if(this.loading)return;
    const target = event.target as HTMLElement | null;
    const isEditingText = !!target?.closest('input,textarea,select,app-ui-select,[contenteditable="true"]');
    const key = event.key.toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && event.altKey && key === 'd') { event.preventDefault(); this.deselect(); this.showShortcutFeedback('Selección cancelada'); return; }
    if (modifier && (key === 'n' || key === 'k' || key === 'u')) {
      if (!this.selected || (isEditingText && !['input','textarea'].includes(target?.tagName.toLowerCase() ?? ''))) return;
      event.preventDefault();
      const format = key === 'n' ? 'bold' : key === 'k' ? 'italic' : 'underline';
      this.toggleFormat(format);
      this.showShortcutFeedback(format === 'bold' ? 'Negrita aplicada' : format === 'italic' ? 'Cursiva aplicada' : 'Subrayado aplicado');
      return;
    }
    if (isEditingText) return;
    if (modifier) {
      if (['z','y','c','v'].includes(key)) event.preventDefault();
      if (key === 'z' && event.shiftKey) { if (this.future.length) { this.redo(); this.showShortcutFeedback('Rehacer'); } }
      else if (key === 'z') { if (this.history.length) { this.undo(); this.showShortcutFeedback('Deshacer'); } }
      else if (key === 'y') { if (this.future.length) { this.redo(); this.showShortcutFeedback('Rehacer'); } }
      else if (key === 'c' && this.selected) { this.clipboardElement = structuredClone(this.selected); this.showShortcutFeedback('Elemento copiado'); }
      else if (key === 'v' && this.clipboardElement) { this.pasteClipboard(); this.showShortcutFeedback('Elemento pegado'); }
      return;
    }
    if ((key === 'delete' || key === 'backspace') && this.selectedIds.length) {event.preventDefault();const before=this.template.elements.length;this.removeSelected();if(this.template.elements.length<before)this.showShortcutFeedback(`${before-this.template.elements.length} elemento(s) eliminado(s)`);}
  }
  private showShortcutFeedback(message: string): void {
    this.shortcutFeedback = message;
    if (this.shortcutFeedbackTimer) clearTimeout(this.shortcutFeedbackTimer);
    this.shortcutFeedbackTimer = setTimeout(() => this.shortcutFeedback = '', 1500);
  }
  applyPreset(presetId: string): void {
    if (this.loading || this.saving) return;
    this.commitHistory();
    const template = this.defaultTemplate(this.documentType);
    const byId = new Map(template.elements.map(element => [element.id, element]));
    const set = (id: string, values: Partial<PrintElement>) => Object.assign(byId.get(id)!, values);
    const palette = presetId === 'executive' ? { ink: '#18324b', accent: '#2b6f77', soft: '#eaf1f3' }
      : presetId === 'minimal' ? { ink: '#252525', accent: '#555555', soft: '#f3f3f3' }
      : presetId === 'compact' ? { ink: '#25364a', accent: '#3566a8', soft: '#edf2fa' }
      : { ink: '#202938', accent: '#315b7d', soft: '#edf2f6' };
    for (const element of template.elements) {
      if (element.type === 'field' || element.type === 'text') element.color = palette.ink;
    }
    if (presetId === 'minimal') {
      set('issuer',{x:40,y:36,width:420,height:34,fontSize:20});
      set('title',{x:470,y:42,width:284,height:28,fontSize:14,color:palette.accent});
      set('address',{x:40,y:76,width:430,height:38,fontSize:10});
      set('ruc',{x:500,y:82,width:254,height:22,fontSize:11});
      set('number',{x:500,y:110,width:254,height:24,fontSize:14});
      set('customer',{x:40,y:180,width:460,height:24,fontSize:12});
      set('customerDoc',{x:40,y:210,width:460,height:20,fontSize:10});
      set('date',{x:520,y:180,width:234,height:20,fontSize:10});
      set('currency',{x:520,y:208,width:234,height:20,fontSize:10});
      set('table',{x:40,y:270,width:714,height:440,fontSize:10,tableStyle:'minimal'});
      set('amountWords',{x:40,y:750,width:400,height:54,fontSize:9});
      set('subtotal',{x:490,y:760,width:264,height:22,fontSize:11});
      set('tax',{x:490,y:788,width:264,height:22,fontSize:11});
      set('total',{x:490,y:820,width:264,height:28,fontSize:15});
      set('qr',{x:40,y:930,width:120,height:120});
      set('printedLegend',{x:180,y:1035,width:574,height:22,fontSize:9,color:palette.accent});
    } else if (presetId === 'executive') {
      set('issuer',{x:40,y:42,width:410,height:42,fontSize:22});
      set('title',{x:490,y:40,width:264,height:30,fontSize:16});
      set('address',{x:40,y:92,width:400,height:44,fontSize:10});
      set('ruc',{x:490,y:82,width:264,height:22,fontSize:13});
      set('number',{x:490,y:112,width:264,height:30,fontSize:17});
      set('customer',{x:40,y:205,width:430,height:26,fontSize:13});
      set('customerDoc',{x:40,y:238,width:430,height:22,fontSize:10});
      set('date',{x:500,y:205,width:254,height:22,fontSize:10});
      set('currency',{x:500,y:235,width:254,height:22,fontSize:10});
      set('table',{x:40,y:300,width:714,height:430,fontSize:11,tableStyle:'boxed'});
      set('amountWords',{x:40,y:765,width:420,height:54,fontSize:10});
      set('subtotal',{x:500,y:770,width:254,height:22,fontSize:11,background:palette.soft});
      set('tax',{x:500,y:800,width:254,height:22,fontSize:11,background:palette.soft});
      set('total',{x:480,y:835,width:274,height:36,fontSize:18,bold:true,color:palette.accent,background:palette.soft});
      set('qr',{x:40,y:930,width:140,height:140});
      set('printedLegend',{x:205,y:1040,width:549,height:22,fontSize:10,color:palette.accent});
    } else if (presetId === 'compact') {
      set('issuer',{x:40,y:30,width:380,height:28,fontSize:16});
      set('title',{x:430,y:30,width:324,height:28,fontSize:15});
      set('address',{x:40,y:64,width:380,height:34,fontSize:9});
      set('ruc',{x:430,y:64,width:324,height:20,fontSize:11});
      set('number',{x:430,y:88,width:324,height:24,fontSize:14});
      set('customer',{x:40,y:145,width:440,height:22,fontSize:11});
      set('customerDoc',{x:40,y:170,width:440,height:18,fontSize:9});
      set('date',{x:500,y:145,width:254,height:18,fontSize:9});
      set('currency',{x:500,y:168,width:254,height:18,fontSize:9});
      set('table',{x:40,y:225,width:714,height:500,fontSize:10,tableStyle:'striped'});
      set('amountWords',{x:40,y:760,width:410,height:44,fontSize:9});
      set('subtotal',{x:500,y:755,width:254,height:20,fontSize:10});
      set('tax',{x:500,y:780,width:254,height:20,fontSize:10});
      set('total',{x:500,y:810,width:254,height:28,fontSize:15,bold:true,color:palette.accent});
      set('qr',{x:40,y:925,width:130,height:130});
      set('printedLegend',{x:190,y:1030,width:564,height:20,fontSize:9});
    } else {
      set('issuer',{x:40,y:38,width:360,height:30,fontSize:18});
      set('title',{x:420,y:38,width:334,height:34,fontSize:18,color:palette.accent});
      set('address',{x:40,y:78,width:360,height:42,fontSize:11});
      set('ruc',{x:420,y:82,width:334,height:24,fontSize:13});
      set('number',{x:420,y:116,width:334,height:28,fontSize:16});
      set('customer',{x:40,y:190,width:500,height:26,fontSize:13});
      set('customerDoc',{x:40,y:222,width:500,height:24,fontSize:11});
      set('date',{x:560,y:190,width:194,height:24,fontSize:11});
      set('currency',{x:560,y:222,width:194,height:24,fontSize:11});
      set('table',{x:40,y:285,width:714,height:470,fontSize:11,tableStyle:'classic'});
      set('amountWords',{x:40,y:800,width:420,height:56,fontSize:10});
      set('subtotal',{x:500,y:800,width:254,height:24,fontSize:12});
      set('tax',{x:500,y:830,width:254,height:24,fontSize:12});
      set('total',{x:500,y:870,width:254,height:32,fontSize:17,bold:true,color:palette.accent});
      set('qr',{x:40,y:930,width:150,height:150});
      set('printedLegend',{x:210,y:1050,width:544,height:24,fontSize:10,color:palette.accent});
    }
    this.template = template;
    this.selectedId = null; this.selectedIds=[];
    this.activePresetId = presetId;
    this.showShortcutFeedback('Diseño «' + (this.presetOptions.find(item => item.id === presetId)?.name ?? 'preestablecido') + '» aplicado');
  }
  private pasteClipboard(): void {
    if (!this.clipboardElement) return;
    this.commitHistory();
    const copy = { ...structuredClone(this.clipboardElement), id: `element-${Date.now()}-${Math.floor(Math.random()*10000)}`,
      x: Math.min(this.clipboardElement.x + 18, this.template.page.width - this.clipboardElement.width),
      y: Math.min(this.clipboardElement.y + 18, this.template.page.height - this.clipboardElement.height) };
    this.template.elements = [...this.template.elements, copy]; this.selectedId = copy.id;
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
    document.body.classList.add('omni-document-printing');
    window.addEventListener('afterprint', () => {
      this.isPrinting = false;
      document.body.classList.remove('omni-document-printing');
    }, { once: true });
    requestAnimationFrame(() => window.print());
  }
  trackById(_: number, item: PrintElement): string { return item.id; }
  displayField(field?: string): string {
    const sample:Record<string,string>={issuerName:'Comercial Andina S.A.C.',issuerRuc:'20601234567',issuerAddress:'Av. Los Próceres 123, Lima',customerName:'Cliente de ejemplo',customerDocument:'71234567',documentNumber:this.documentType==='01'?'F001-00000001':'B001-00000001',issueDate:'19/12/2026',currency:'PEN',subtotal:'100.00',tax:'18.00',total:'118.00',amountInWords:'CIENTO DIECIOCHO Y 00/100 SOLES'};
    if(this.previewWithCompanyData&&this.companyPreviewData){const c=this.companyPreviewData;const values:Record<string,unknown>={issuerName:c.legalName??c.businessName??c.companyName??c.name,issuerRuc:c.ruc??c.taxId??c.documentNumber,issuerAddress:c.address??c.fiscalAddress};const v=values[field??''];if(v!==undefined&&v!==null&&String(v).trim())return String(v);}
    return sample[field??'']??`[${field??'dato'}]`;
  }
  toggleCompanyPreview():void{this.previewWithCompanyData=!this.previewWithCompanyData;this.toast.success(this.previewWithCompanyData?'Vista con datos de empresa aplicada; los datos faltantes se simulan.':'Vista de datos simulados aplicada.');}
  toggleFormat(format: 'bold' | 'italic' | 'underline'): void {
    const item = this.selected; if (!item) return;
    this.commitHistory();
    item[format] = !item[format];
  }
  toggleTableColumn(column: string, checked: boolean): void {
    const item = this.selected; if (!item || item.type !== 'table') return;
    const columns = new Set(item.tableColumns ?? ['description','quantity','unit','unitPrice','total']);
    if (checked) columns.add(column);
    else {
      if (columns.size <= 1) { this.toast.error('La tabla debe conservar al menos una columna visible.'); return; }
      columns.delete(column);
    }
    item.tableColumns = this.tableColumnOptions.map(option => option.value).filter(value => columns.has(value));
  }
  isTableColumnVisible(item: PrintElement, column: string): boolean {
    return (item.tableColumns ?? ['description','quantity','unit','unitPrice','total']).includes(column);
  }
  onCompanyLogoToggle(item: PrintElement, checked: boolean): void {
    item.useCompanyLogo = checked;
  }
  ngOnDestroy(): void { this.clearReferenceImage(); if(this.shortcutFeedbackTimer)clearTimeout(this.shortcutFeedbackTimer);if(this.pendingMarqueeTimer)clearTimeout(this.pendingMarqueeTimer); }
  private defaultTemplate(type: PrintDocumentType): PrintTemplate {
    const title=type==='01'?'FACTURA ELECTRÓNICA':'BOLETA DE VENTA ELECTRÓNICA';
    return { page:{width:794,height:1123,unit:'px',format:'A4',margins:{top:24,right:24,bottom:24,left:24}}, elements:[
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