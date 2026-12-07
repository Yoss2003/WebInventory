import { TestBed } from '@angular/core/testing';
import { of, throwError, Subject } from 'rxjs';
import { ExternalConsultasComponent } from './external-consultas';
import { ExternalConsultasService, ExchangeRate, SunatRuc } from '../../core/services/external-consultas';
import { ToastService } from '../../shared/toast/toast.service';

const quote=(date='2026-11-06'):ExchangeRate=>({id:1,date,baseCurrency:'EUR',quoteCurrency:'PEN',buyPrice:4.01,sellPrice:4.09,accountingPrice:null});

describe('Exchange rate partial results',()=>{
  it('switches the dashboard between purchase/sale and SBS accounting values',()=>{
    TestBed.configureTestingModule({providers:[{provide:ExternalConsultasService,useValue:{}}]});
    const page=TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    expect(page.showAccountingRates).toBe(false);
    page.toggleAccountingRates();
    expect(page.showAccountingRates).toBe(true);
    page.toggleAccountingRates();
    expect(page.showAccountingRates).toBe(false);
  });
  it.each(['USD','EUR'])('retains the successful currency when %s fails',failed=>{
    const calls:string[]=[];
    TestBed.configureTestingModule({providers:[{provide:ExternalConsultasService,useValue:{exchangeRate:(code:string)=>{
      calls.push(code);return code===failed?throwError(()=>new Error('offline')):of(quote());
    }}}]});
    const page=TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    page.usd=quote('2020-01-01');page.eur=quote('2020-01-01');
    page.loadRates();
    expect(calls).toEqual(['USD','EUR']);
    expect(failed==='USD'?page.usd:page.eur).toBeNull();
    expect(failed==='USD'?page.eur:page.usd).toBeTruthy();
    expect(failed==='USD'?page.usdError:page.eurError).toBeTruthy();
    expect(page.loadingRates).toBe(false);
  });
  it('classifies calendar dates using Lima even after UTC midnight',()=>{
    TestBed.configureTestingModule({providers:[{provide:ExternalConsultasService,useValue:{}}]});
    const page=TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    const now=new Date('2026-11-07T02:00:00Z');
    expect(page.rateStatus(quote(),now)).toBe('Actual según fecha de API');
    expect(page.rateStatus(quote('2026-11-05'),now)).toBe('Histórico');
    expect(page.rateStatus(quote('2026-11-07'),now)).toContain('futura');
    expect(page.rateStatus(quote('2026-02-30'),now)).toContain('no verificable');
  });
  it('blocks overlapping refreshes and clears previous results',()=>{
    let calls=0;const response=new Subject<ExchangeRate>();
    TestBed.configureTestingModule({providers:[{provide:ExternalConsultasService,useValue:{exchangeRate:()=>{calls++;return response;}}}]});
    const page=TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    page.usd=quote();page.loadRates();page.loadRates();
    expect(calls).toBe(2);expect(page.usd).toBeNull();
    response.next(quote());response.complete();
    expect(page.loadingRates).toBe(false);
  });
});


describe('RUC consultation validation',()=>{
  it('accepts an eleven-digit RUC and calls the Suppliers consultation endpoint',()=>{
    const result:SunatRuc={ruc:'20100070970',businessName:'EMPRESA DE PRUEBA'};
    let consulted='';
    const api={
      ruc:(value:string)=>{consulted=value;return of(result);},
      exchangeRate:()=>of(quote())
    };
    TestBed.configureTestingModule({providers:[
      {provide:ExternalConsultasService,useValue:api},
      {provide:ToastService,useValue:{warning:()=>undefined,error:()=>undefined,success:()=>undefined,info:()=>undefined}}
    ]});
    const page=TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    page.ruc='20100070970';
    page.searchRuc();
    expect(consulted).toBe('20100070970');
    expect(page.sunat?.businessName).toBe('EMPRESA DE PRUEBA');
    expect(page.error).toBe('');
  });
});

describe('RUC consultation: expanded fiscal snapshot', () => {
  it('maps advanced fields saved in the supplier fiscal snapshot when the API serves a cached supplier', () => {
    const api = {
      ruc: () => of({
        ruc: '20100070970',
        businessName: 'EMPRESA DE PRUEBA',
        address: 'AV. EJEMPLO 123',
        estado: 'ACTIVO',
        condicion: 'HABIDO',
        lookupFromCache: true,
        fiscalDataJson: JSON.stringify({
          tipo: 'SOCIEDAD ANONIMA CERRADA',
          actividad_economica: 'VENTA AL POR MAYOR',
          ubigeo: '150101',
          numero_trabajadores: '25',
          tipo_facturacion: 'COMPUTARIZADO',
          tipo_contabilidad: 'COMPUTARIZADO',
          comercio_exterior: 'NO',
          es_agente_retencion: false,
          es_buen_contribuyente: true
        })
      }),
      exchangeRate: () => of(quote())
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ExternalConsultasService, useValue: api },
        { provide: ToastService, useValue: { warning: () => undefined, error: () => undefined, success: () => undefined, info: () => undefined } }
      ]
    });

    const page = TestBed.createComponent(ExternalConsultasComponent).componentInstance;
    page.ruc = '20100070970';
    page.searchRuc();

    expect(page.sunat?.lookupFromCache).toBe(true);
    expect(page.sunat?.tipoContribuyente).toBe('SOCIEDAD ANONIMA CERRADA');
    expect(page.sunat?.actividadEconomica).toBe('VENTA AL POR MAYOR');
    expect(page.sunat?.ubigeo).toBe('150101');
    expect(page.sunat?.numeroTrabajadores).toBe('25');
    expect(page.sunat?.tipoFacturacion).toBe('COMPUTARIZADO');
    expect(page.sunat?.tipoContabilidad).toBe('COMPUTARIZADO');
    expect(page.sunat?.comercioExterior).toBe('NO');
    expect(page.sunat?.esAgenteRetencion).toBe(false);
    expect(page.sunat?.esBuenContribuyente).toBe(true);
    expect(page.sunat?.advancedDataAvailable).toBe(true);
  });
});
