import { CompanyDatePipe } from '../../shared/company-date.pipe';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../shared/money.pipe';
import { ChangeDetectorRef, Component, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatDialogRef } from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { provideNativeDateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { finalize, timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ExternalConsultasService, SunatRuc, ExchangeRate } from '../../core/services/external-consultas';
import { ToastService } from '../../shared/toast/toast.service';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { ModalShellComponent } from '../../shared/ui/components/modal-shell/modal-shell.component';
import type { ModalActionId, ModalFooterAction } from '../../shared/ui/models/modal-standard.model';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';

@Component({selector:'app-external-consultas',standalone:true,imports:[CompanyDatePipe, MoneyPipe, UiControlDirective, UiButtonDirective, UiPageHeadingComponent, CommonModule,FormsModule,MatIconModule,MatDatepickerModule,MatFormFieldModule,MatInputModule,ModalShellComponent,UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent],providers:[provideNativeDateAdapter(),{provide:MAT_DATE_LOCALE,useValue:'es-PE'}],templateUrl:'./external-consultas.html',styleUrl:'./external-consultas.scss'})
export class ExternalConsultasComponent implements OnInit {
  private readonly api=inject(ExternalConsultasService);
  private readonly router=inject(Router, { optional: true });
  private readonly cdr=inject(ChangeDetectorRef);

  private readonly modalStandards=inject(ModalStandardService);
  @ViewChild('fxHistoryDialog') private fxHistoryTemplate?: TemplateRef<unknown>;
  private fxHistoryRef?: MatDialogRef<unknown>;
  private readonly toast=inject(ToastService); // UX_FINAL_TOAST_CONSULTAS
  ruc=''; sunat:SunatRuc|null=null; usd:ExchangeRate|null=null; eur:ExchangeRate|null=null;
  usdStatus='';eurStatus='';
  showAccountingRates = false;
  error=''; usdError=''; eurError=''; loadingRuc=false; loadingRates=false;
  private pendingRates=0;
  ratesFrom=''; ratesTo=''; loadingHistory=false; historyRequested=false; historyHasLoaded=false;
  historyError=''; historyRates:ExchangeRate[]=[];
  historyPage = 1; historyPageSize = 10;
  get paginatedHistoryRates(): ExchangeRate[] { const start = (this.historyPage - 1) * this.historyPageSize; return this.historyRates.slice(start, start + this.historyPageSize); }
  toggleAccountingRates(): void {
    this.showAccountingRates = !this.showAccountingRates;
  }

  openAdvancedFilters():void {
    if (!this.fxHistoryTemplate || this.fxHistoryRef) return;
    this.initializeHistoryRange();
    const ref=this.modalStandards.openTemplate(this.fxHistoryTemplate,'filters',{
      panelClass:['fx-history-modal'],
      width:'min(620px, calc(100vw - 24px))',maxWidth:'calc(100vw - 24px)',
      maxHeight:'calc(100dvh - 24px)',autoFocus:false,restoreFocus:true
    });
    this.fxHistoryRef=ref;
    this.loadHistoryRates();
    ref.afterClosed().subscribe(()=>{if(this.fxHistoryRef===ref)this.fxHistoryRef=undefined;});
  }
  get filterModalActions(): ModalFooterAction[] {
    return [{ id: 'cancel', label: 'Cerrar', tone: 'secondary', order: 0 }];
  }
  handleFilterModalAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.closeAdvancedFilters();
  }
  closeAdvancedFilters():void {this.fxHistoryRef?.close();}
  /* Última cotización verificada al entrar a la vista. */
  ngOnInit():void { this.loadRates(); }
  private initializeHistoryRange(): void {
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - 30);
    if (!this.ratesFrom) this.ratesFrom = this.dateOnly(from);
    if (!this.ratesTo) this.ratesTo = this.dateOnly(today);
  }
  get ratesFromDate():Date|null { return this.ratesFrom ? new Date(this.ratesFrom+'T12:00:00') : null; }
  get ratesToDate():Date|null { return this.ratesTo ? new Date(this.ratesTo+'T12:00:00') : null; }
  setRatesFrom(date:Date|null):void { this.ratesFrom=this.dateOnly(date); }
  setRatesTo(date:Date|null):void { this.ratesTo=this.dateOnly(date); }
  private dateOnly(date:Date|null):string { if(!date||Number.isNaN(date.getTime()))return '';const pad=(n:number)=>String(n).padStart(2,'0');return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate()); }
  get refreshing(): boolean { return this.loadingRates || this.loadingRuc; }

  openSupplierCatalog(): void {
    void this.router?.navigate(['/dashboard/catalogo-general']);
  }

  refresh(): void {
    this.loadRates();
    if (/^\d{11}$/.test(this.ruc.trim())) this.searchRuc();
  }

  clearRuc():void {
    this.ruc='';
    this.sunat=null;
    this.error='';
    this.cdr.markForCheck();
  }

  loadHistoryRates():void {
    if(this.loadingHistory)return;
    this.historyPage = 1;
    this.historyError=''; this.historyRequested=false;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(this.ratesFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(this.ratesTo)){
      this.historyError='Selecciona ambas fechas para consultar el historial.';this.toast.warning(this.historyError);this.cdr.markForCheck();return;
    }
    if(this.ratesFrom>this.ratesTo){this.historyError='La fecha Desde no puede ser posterior a Hasta.';this.toast.warning(this.historyError);this.cdr.markForCheck();return;}
    this.loadingHistory=true;this.cdr.markForCheck();
    this.api.exchangeRatesAll().pipe(timeout(20000),finalize(()=>{this.loadingHistory=false;this.historyHasLoaded=true;this.cdr.markForCheck();})).subscribe({
      next:rates=>{
        this.historyRates=(Array.isArray(rates)?rates:[]).filter(rate=>
          (rate.baseCurrency==='USD'||rate.baseCurrency==='EUR') &&
          (rate.date||'').slice(0,10)>=this.ratesFrom && (rate.date||'').slice(0,10)<=this.ratesTo
        ).sort((a,b)=>b.date.localeCompare(a.date));
        this.historyRequested=true;this.cdr.markForCheck();
      },
      error:()=>{this.historyError='No se pudo consultar el historial registrado en la API.';this.toast.error(this.historyError);this.cdr.markForCheck();}
    });
  }

  private normalizeSunatResult(result: SunatRuc): SunatRuc {
    let fiscal: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(result.fiscalDataJson || '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        fiscal = parsed as Record<string, unknown>;
      }
    } catch {
      // Una instantánea histórica inválida no debe impedir mostrar el resto de la consulta.
    }

    const textValue = (direct: string | null | undefined, key: string): string | undefined => {
      const current = String(direct ?? '').trim();
      if (current && current !== '-') return current;
      const fallback = fiscal[key];
      if (fallback == null || fallback === '') return undefined;
      if (typeof fallback === 'boolean') return fallback ? 'Sí' : 'No';
      const normalized = String(fallback).trim();
      return normalized && normalized !== '-' ? normalized : undefined;
    };
    const booleanValue = (direct: boolean | null | undefined, key: string): boolean | undefined => {
      if (typeof direct === 'boolean') return direct;
      const fallback = fiscal[key];
      return typeof fallback === 'boolean' ? fallback : undefined;
    };

    return {
      ...result,
      tipoContribuyente: textValue(result.tipoContribuyente, 'tipo'),
      actividadEconomica: textValue(result.actividadEconomica, 'actividad_economica'),
      ubigeo: textValue(result.ubigeo, 'ubigeo'),
      numeroTrabajadores: textValue(result.numeroTrabajadores, 'numero_trabajadores'),
      tipoFacturacion: textValue(result.tipoFacturacion, 'tipo_facturacion'),
      tipoContabilidad: textValue(result.tipoContabilidad, 'tipo_contabilidad'),
      comercioExterior: textValue(result.comercioExterior, 'comercio_exterior'),
      esAgenteRetencion: booleanValue(result.esAgenteRetencion, 'es_agente_retencion'),
      esBuenContribuyente: booleanValue(result.esBuenContribuyente, 'es_buen_contribuyente'),
      advancedDataAvailable: result.advancedDataAvailable ?? Object.keys(fiscal).length > 0
    };
  }

  searchRuc():void {
    const ruc = this.ruc.trim();
    this.error = '';
    this.sunat = null;
    if (!/^\d{11}$/.test(ruc)) {
      this.error = 'RUC inválido (11 dígitos).';
      this.toast.warning(this.error);
      return;
    }
    if (this.loadingRuc) return;
    this.loadingRuc = true;
    this.cdr.markForCheck();
    this.api.ruc(ruc).pipe(
      timeout(20000),
      finalize(() => {
        this.loadingRuc = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: result => {
        this.sunat = this.normalizeSunatResult(result);
        this.cdr.markForCheck();
      },
      error: () => {
        this.error = 'No se pudo consultar el RUC. Verifica el servicio de consulta en la API.';
        this.toast.error(this.error);
        this.cdr.markForCheck();
      }
    });
  }

  loadRates():void {
    if(this.loadingRates)return;
    this.loadingRates=true;
    this.pendingRates=2;
    this.usd=null;this.eur=null;
    this.usdStatus='';this.eurStatus='';
    this.usdError='';this.eurError='';
    this.cdr.markForCheck();

    this.loadSingleRate('USD');
    this.loadSingleRate('EUR');
  }

  private loadSingleRate(currency:'USD'|'EUR'):void {
    this.api.exchangeRate(currency).pipe(
      timeout(20000),
      finalize(()=>{
        this.pendingRates=Math.max(0,this.pendingRates-1);
        this.loadingRates=this.pendingRates>0;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next:rate=>{
        if(currency==='USD'){
          this.usd=rate;
          this.usdStatus=this.rateStatus(rate);
        }else{
          this.eur=rate;
          this.eurStatus=this.rateStatus(rate);
        }
        this.cdr.markForCheck();
      },
      error:()=>{
        if(currency==='USD')this.usdError='No se pudo consultar USD. Vuelve a intentar.';
        else this.eurError='No se pudo consultar EUR. Vuelve a intentar.';
        this.toast.error(currency==='USD'?this.usdError:this.eurError);
        this.cdr.markForCheck();
      }
    });
  }

  rateStatus(rate:ExchangeRate,now=new Date()):string {
    // La API entrega una fecha civil, no una hora que deba convertirse de zona.
    const date=rate.date?.slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)return 'Fecha no verificable';
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
    const part=(name:string)=>parts.find(item=>item.type===name)?.value;
    const today=`${part('year')}-${part('month')}-${part('day')}`;
    return date===today?'Actual según fecha de API':date<today?'Histórico':'Fecha futura: verificar';
  }
}
