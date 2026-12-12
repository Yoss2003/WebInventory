import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { animate, style, transition, trigger } from '@angular/animations';
import { forkJoin } from 'rxjs';
import { Article } from '../../core/models/article.model';
import { Movement } from '../../core/models/movement.model';
import { ArticleService } from '../../core/services/articles';
import { InventoryContextService } from '../../core/services/inventory-context';
import { MovementService } from '../../core/services/movement';
import { ToastService } from '../../shared/toast/toast.service';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { UiSelectComponent, UiSelectOption } from '../../shared/ui/components/ui-select/ui-select.component';
import { MatIconModule } from '@angular/material/icon';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

type MetricKind = 'capital'|'losses'|'critical'|'margin'|'stagnant'|'topProducts';
type TrackingFilter = 'all'|'standard'|'bulk'|'serialized';
type InsightKind = 'critical'|'margin'|'stagnant'|'topProducts';
interface ChartRow { label:string; value:number; detail:string; }

@Component({selector:'app-analytics',standalone:true,imports:[CommonModule,FormsModule,MatIconModule,MatNativeDateModule,MatDatepickerModule,MatFormFieldModule,MatInputModule,UiButtonDirective,UiControlDirective,UiPageHeadingComponent,UiSelectComponent],templateUrl:'./analytics.html',styleUrl:'./analytics.scss',animations:[trigger('insightBackdrop',[transition(':enter',[style({opacity:0}),animate('160ms ease-out',style({opacity:1}))]),transition(':leave',[animate('160ms ease-in',style({opacity:0}))])]),trigger('insightDialog',[transition(':enter',[style({opacity:0,transform:'scale(.96)'}),animate('180ms cubic-bezier(.2,.75,.2,1)',style({opacity:1,transform:'scale(1)'}))]),transition(':leave',[animate('140ms ease-in',style({opacity:0,transform:'scale(.97)'}))])])]})
export class AnalyticsComponent implements OnInit {
  private readonly articlesApi=inject(ArticleService);
  private readonly movementsApi=inject(MovementService);
  private readonly inventory=inject(InventoryContextService);
  private readonly toast=inject(ToastService);
  private readonly cdr=inject(ChangeDetectorRef);

  articles:Article[]=[];
  movements:Movement[]=[];
  loading=true;
  viewMode:'cards'|'charts'='cards';
  selectedMetric:MetricKind='capital';
  trackingFilter:TrackingFilter='all';
  selectedInsight:InsightKind|null=null;
  draftFromDate=this.defaultWeekStart();
  draftToDate=new Date();
  appliedFromDate=this.draftFromDate;
  appliedToDate=this.draftToDate;
  animationPhase=false;
  activePointIndex:number|null=null;
  pointPinned=false;
  tooltipVisible=false;
  private hidePointTimer:ReturnType<typeof setTimeout>|null=null;
  readonly trackingOptions:UiSelectOption[]=[{value:'all',label:'Todos los artículos'},{value:'standard',label:'Estándar'},{value:'bulk',label:'A granel'},{value:'serialized',label:'Serializados'}];
  readonly metricOptions:UiSelectOption[]=[
    {value:'capital',label:'Capital en existencias'},
    {value:'losses',label:'Mermas estimadas'},
    {value:'critical',label:'Alertas de reposición'},
    {value:'margin',label:'Riesgo de margen'},
    {value:'stagnant',label:'Sin movimiento reciente'},
    {value:'topProducts',label:'Mayor valor vendido'}
  ];

  ngOnInit():void{this.load();}
  load():void{
    this.loading=true;
    forkJoin({articles:this.articlesApi.getArticles(),movements:this.movementsApi.getMovements()}).subscribe({
      next:r=>{this.articles=r.articles;this.movements=r.movements;this.loading=false;this.cdr.markForCheck();},
      error:()=>{this.loading=false;this.toast.error('No se pudo cargar el análisis del inventario.');this.cdr.markForCheck();}
    });
  }
  get validRange():boolean{return !!this.draftFromDate&&!!this.draftToDate&&this.draftFromDate.getTime()<=this.draftToDate.getTime();}
  get inventoryArticles():Article[]{return this.articles.filter(a=>a.inventoryId===this.inventory.activeInventoryId&&a.isActive);}
  get inventoryMovements():Movement[]{const ids=new Set(this.inventoryArticles.map(a=>a.id));return this.movements.filter(m=>ids.has(m.articleId));}
  get dateRangeMovements():Movement[]{
    if(!this.validRange)return [];
    const start=this.startOfDay(this.appliedFromDate);
    const end=this.endOfDay(this.appliedToDate);
    return this.inventoryMovements.filter(m=>{const d=new Date(m.movementDate);return d>=start&&d<=end;});
  }
  get outflows():Movement[]{const ids=new Set(this.chartArticles.map(a=>a.id));return this.dateRangeMovements.filter(m=>m.actionId===2&&ids.has(m.articleId));}
  get chartArticles():Article[]{return this.inventoryArticles.filter(a=>{
    if(this.trackingFilter==='all')return true;
    const mode=String(a.trackingMode??a.tracking??0).toLocaleLowerCase('es');
    const bulk=['2','bulk','a granel','granel'].includes(mode)||String(a.measurementUnit).toLocaleLowerCase('es').includes('kg');
    const serial=['1','serialized','serializado','serial'].includes(mode);
    return this.trackingFilter==='bulk'?bulk:this.trackingFilter==='serialized'?serial:!bulk&&!serial;
  });}
  get chartOutflows():Movement[]{const ids=new Set(this.chartArticles.map(a=>a.id));return this.dateRangeMovements.filter(m=>m.actionId===2&&ids.has(m.articleId));}
  onTrackingChange(value:unknown):void{if(['all','standard','bulk','serialized'].includes(String(value))){this.trackingFilter=value as TrackingFilter;this.activePointIndex=null;this.animateContent();}}
  get capital():number{return this.chartArticles.reduce((sum,a)=>sum+a.stock*(a.acquisitionPrice||0),0);}
  get losses():number{return this.outflows.reduce((sum,m)=>sum+(m.amount||0)*(this.article(m.articleId)?.acquisitionPrice||0),0);}
  get critical():Article[]{return this.chartArticles.filter(a=>a.stock<=5).sort((a,b)=>a.stock-b.stock);}
  get lowMargin():Article[]{return this.chartArticles.filter(a=>!!a.acquisitionPrice&&!!a.salePrice&&(a.salePrice-a.acquisitionPrice)/a.acquisitionPrice<.15);}
  get stagnant():Article[]{return this.chartArticles.filter(a=>this.daysSince(a.registrationDate)>30&&a.stock>=5&&this.outflowFor(a.id)<(String(a.measurementUnit).toLowerCase().includes('kg')?8:5));}
  get topProducts():{article:Article;value:number}[]{return this.chartArticles.map(article=>({article,value:this.outflows.filter(m=>m.articleId===article.id).reduce((sum,m)=>sum+(m.amount||0)*(m.salePrice||article.salePrice||0),0)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value);}
  article(id:number):Article|undefined{return this.articles.find(a=>a.id===id);}
  private outflowFor(id:number):number{return this.outflows.filter(m=>m.articleId===id).reduce((sum,m)=>sum+(m.amount||0),0);}
  private daysSince(value?:string):number{return value?Math.floor((Date.now()-new Date(value).getTime())/86400000):0;}

  get metricName():string{return this.metricOptions.find(o=>o.value===this.selectedMetric)?.label||'Indicador';}
  get chartDescription():string{
    const text:Record<MetricKind,string>={
      capital:'Valor actual del stock por artículo, calculado con el costo de adquisición registrado.',
      losses:'Valor de las salidas al costo de adquisición dentro del periodo elegido.',
      critical:'Existencias de artículos cuyo stock está en el nivel crítico definido por el sistema (cinco o menos).',
      margin:'Porcentaje sobre costo de los artículos con una diferencia menor al 15%.',
      stagnant:'Stock en artículos con pocas salidas durante el periodo y más de 30 días registrados.',
      topProducts:'Valor de las salidas por artículo usando el precio de venta registrado.'
    };
    return text[this.selectedMetric];
  }
  get chartRows():ChartRow[]{
    if(this.selectedMetric==='losses')return this.lossBuckets;
    if(this.selectedMetric==='capital')return this.chartArticles.map(a=>({label:a.name,value:a.stock*(a.acquisitionPrice||0),detail:'Stock '+this.quantity(a.stock)+' '+a.measurementUnit+' · costo '+this.currency(a.acquisitionPrice||0)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value).slice(0,10);
    if(this.selectedMetric==='critical')return this.critical.filter(a=>this.chartArticles.some(x=>x.id===a.id)).map(a=>({label:a.name,value:a.stock,detail:this.quantity(a.stock)+' '+a.measurementUnit+' · nivel crítico ≤ 5'})).slice(0,10);
    if(this.selectedMetric==='margin')return this.lowMargin.filter(a=>this.chartArticles.some(x=>x.id===a.id)).map(a=>({label:a.name,value:((a.salePrice||0)-(a.acquisitionPrice||0))/(a.acquisitionPrice||1)*100,detail:'Costo '+this.currency(a.acquisitionPrice||0)+' · venta '+this.currency(a.salePrice||0)})).sort((a,b)=>a.value-b.value).slice(0,10);
    if(this.selectedMetric==='stagnant')return this.stagnant.filter(a=>this.chartArticles.some(x=>x.id===a.id)).map(a=>({label:a.name,value:a.stock,detail:this.quantity(this.chartOutflows.filter(m=>m.articleId===a.id).reduce((sum,m)=>sum+(m.amount||0),0))+' salidas en el periodo · stock '+this.quantity(a.stock)+' '+a.measurementUnit})).slice(0,10);
    return this.topProducts.filter(x=>this.chartArticles.some(a=>a.id===x.article.id)).slice(0,10).map(x=>({label:x.article.name,value:x.value,detail:this.quantity(this.chartOutflows.filter(m=>m.articleId===x.article.id).reduce((sum,m)=>sum+(m.amount||0),0))+' unidades · precio '+this.currency(x.article.salePrice||0)}));
  }
  get lossBuckets():ChartRow[]{
    if(!this.validRange)return [];
    const start=this.startOfDay(this.appliedFromDate);
    const finish=this.startOfDay(this.appliedToDate);
    const days=Math.max(1,Math.floor((finish.getTime()-start.getTime())/86400000)+1);
    const step=Math.max(days<=31?1:days<=180?7:30,Math.ceil(days/14));
    const rows:ChartRow[]=[];
    for(let offset=0;offset<days;offset+=step){
      const bucketStart=new Date(start.getFullYear(),start.getMonth(),start.getDate()+offset);
      const bucketEnd=new Date(bucketStart);
      bucketEnd.setDate(bucketEnd.getDate()+step-1);
      if(bucketEnd>finish)bucketEnd.setTime(finish.getTime());
      bucketEnd.setHours(23,59,59,999);
      const bucketMovements=this.chartOutflows.filter(m=>{const d=new Date(m.movementDate);return d>=bucketStart&&d<=bucketEnd;});
      const value=bucketMovements.reduce((sum,m)=>sum+(m.amount||0)*(this.article(m.articleId)?.acquisitionPrice||0),0);
      const amount=bucketMovements.reduce((sum,m)=>sum+(m.amount||0),0);
      rows.push({label:bucketStart.toLocaleDateString('es-PE',{day:'2-digit',month:'short'}),value,detail:bucketMovements.length+' movimientos · '+this.quantity(amount)+' unidades'});
    }
    return rows;
  }
  get metricTotal():number{
    if(this.selectedMetric==='capital')return this.chartArticles.reduce((sum,a)=>sum+a.stock*(a.acquisitionPrice||0),0);
    if(this.selectedMetric==='losses')return this.chartOutflows.reduce((sum,m)=>sum+(m.amount||0)*(this.article(m.articleId)?.acquisitionPrice||0),0);
    if(this.selectedMetric==='critical')return this.critical.filter(a=>this.chartArticles.some(x=>x.id===a.id)).length;
    if(this.selectedMetric==='margin')return this.lowMargin.filter(a=>this.chartArticles.some(x=>x.id===a.id)).length;
    if(this.selectedMetric==='stagnant')return this.stagnant.filter(a=>this.chartArticles.some(x=>x.id===a.id)).length;
    return this.topProducts.filter(x=>this.chartArticles.some(a=>a.id===x.article.id)).reduce((sum,x)=>sum+x.value,0);
  }
  get metricTotalLabel():string{
    if(['capital','losses','topProducts'].includes(this.selectedMetric))return this.currency(this.metricTotal);
    return this.metricTotal+' artículos';
  }
  get metricContext():string{
    if(this.selectedMetric==='capital')return this.chartArticles.length+' artículos activos · valores actuales · '+this.trackingLabel;
    if(this.selectedMetric==='losses')return this.chartOutflows.length+' salidas valorizadas · '+this.dateLabel+' · '+this.trackingLabel;
    if(this.selectedMetric==='critical')return 'Umbral aplicado: stock igual o menor a cinco unidades · '+this.trackingLabel;
    if(this.selectedMetric==='margin')return 'Margen sobre costo menor al 15% · '+this.lowMargin.filter(a=>this.chartArticles.some(x=>x.id===a.id)).length+' artículos · '+this.trackingLabel;
    if(this.selectedMetric==='stagnant')return 'Poca salida dentro del periodo · '+this.stagnant.filter(a=>this.chartArticles.some(x=>x.id===a.id)).length+' artículos · '+this.trackingLabel;
    return this.chartOutflows.length+' salidas · '+this.dateLabel+' · '+this.trackingLabel;
  }
  get trackingLabel():string{return this.trackingOptions.find(x=>x.value===this.trackingFilter)?.label||'Todos los artículos';}
  get dateLabel():string{return this.dateKey(this.appliedFromDate)+' a '+this.dateKey(this.appliedToDate);}
  get isLineChart():boolean{return this.selectedMetric==='losses';}
  get maxChartValue():number{return Math.max(0,...this.chartRows.map(row=>row.value));}
  get pointSequenceDuration():number{return Math.min(1400,this.chartRows.length*100);}
  get lineAnimationDelay():number{return this.pointSequenceDuration+50;}
  get lineAnimationDuration():number{return this.chartRows.length>1?this.pointSequenceDuration/(this.chartRows.length-1):this.pointSequenceDuration;}
  lineSegmentLength(index:number):number{const dx=this.chartX(index+1)-this.chartX(index);const dy=this.chartY(this.chartRows[index+1]?.value||0)-this.chartY(this.chartRows[index]?.value||0);return Math.max(1,Math.sqrt(dx*dx+dy*dy));}
  lineSegmentDelay(index:number):number{return this.lineAnimationDelay+index*this.lineAnimationDuration;}
  chartX(index:number):number{return this.chartRows.length<=1?300:index*600/(this.chartRows.length-1);}
  chartY(value:number):number{const max=this.maxChartValue||1;return 148-(value/max)*120;}
  pointLeft(index:number):number{return this.chartX(index)/6;}
  pointTop(index:number):number{return this.chartY(this.chartRows[index]?.value||0)/1.8;}
  pointDelay(index:number):number{return index*100;}
  barWidth(value:number):number{return Math.max(1,value/(this.maxChartValue||1)*100);}
  showLineLabel(index:number):boolean{return this.chartRows.length<=14||index%Math.ceil(this.chartRows.length/10)===0;}
  displayValue(value:number):string{
    if(['capital','losses','topProducts'].includes(this.selectedMetric))return this.currency(value);
    if(this.selectedMetric==='margin')return value.toFixed(1)+'%';
    return this.quantity(value)+' '+(this.selectedMetric==='critical'||this.selectedMetric==='stagnant'?'unidades':'');
  }
  private currency(value:number):string{return new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN',maximumFractionDigits:2}).format(value);}
  private quantity(value:number):string{return new Intl.NumberFormat('es-PE',{maximumFractionDigits:2}).format(value);}
  private dateKey(date:Date):string{return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');}
  private startOfDay(date:Date):Date{return new Date(date.getFullYear(),date.getMonth(),date.getDate());}
  private endOfDay(date:Date):Date{return new Date(date.getFullYear(),date.getMonth(),date.getDate(),23,59,59,999);}
  private defaultWeekStart():Date{const d=new Date();const weekday=d.getDay()||7;d.setDate(d.getDate()-weekday+1);return this.startOfDay(d);}
  onMetricChange(value:unknown):void{if(['capital','losses','critical','margin','stagnant','topProducts'].includes(String(value))){this.selectedMetric=value as MetricKind;this.activePointIndex=null;this.pointPinned=false;this.tooltipVisible=false;}this.animateContent();}
  onViewChange(mode:'cards'|'charts'):void{this.viewMode=mode;this.animateContent();}
  applyFilter():void{if(!this.validRange)return;this.appliedFromDate=this.startOfDay(this.draftFromDate);this.appliedToDate=this.startOfDay(this.draftToDate);this.activePointIndex=null;this.pointPinned=false;this.tooltipVisible=false;this.animateContent();}
  private animateContent():void{this.animationPhase=!this.animationPhase;}
  showPoint(index:number):void{if(this.hidePointTimer){clearTimeout(this.hidePointTimer);this.hidePointTimer=null;}this.activePointIndex=index;this.pointPinned=false;this.tooltipVisible=true;}
  hidePoint():void{if(this.pointPinned||this.activePointIndex===null)return;const index=this.activePointIndex;this.tooltipVisible=false;if(this.hidePointTimer)clearTimeout(this.hidePointTimer);this.hidePointTimer=setTimeout(()=>{if(!this.pointPinned&&this.activePointIndex===index)this.activePointIndex=null;this.hidePointTimer=null;this.cdr.markForCheck();},210);}
  closePoint():void{this.pointPinned=false;this.hidePoint();}
  togglePoint(index:number):void{if(this.pointPinned&&this.activePointIndex===index){this.closePoint();return;}if(this.hidePointTimer){clearTimeout(this.hidePointTimer);this.hidePointTimer=null;}this.activePointIndex=index;this.pointPinned=true;this.tooltipVisible=true;}
  get activePoint():ChartRow|undefined{return this.activePointIndex===null?undefined:this.chartRows[this.activePointIndex];}
  get tooltipLeft():number{if(this.activePointIndex===null)return 50;return this.pointLeft(this.activePointIndex);}
  get tooltipTop():number{if(this.activePointIndex===null)return 0;return this.chartY(this.chartRows[this.activePointIndex]?.value||0)/1.8;}
  get tooltipAlign(): 'left'|'center'|'right'{if(this.tooltipLeft<15)return 'left';if(this.tooltipLeft>85)return 'right';return 'center';}
  get tooltipBelow():boolean{return this.tooltipTop<42;}

  openInsight(kind:InsightKind):void{this.selectedInsight=kind;}
  closeInsight():void{this.selectedInsight=null;}
  get insightTitle():string{
    const titles:Record<InsightKind,string>={critical:'Detalle de reposición',margin:'Detalle de precios',stagnant:'Detalle de artículos sin movimiento',topProducts:'Detalle de productos más vendidos'};
    return this.selectedInsight?titles[this.selectedInsight]:'Detalle del análisis';
  }
  get insightRows():Array<{name:string;primary:string;secondary:string}>{
    if(this.selectedInsight==='critical')return this.critical.map(a=>({name:a.name,primary:this.quantity(a.stock)+' '+a.measurementUnit,secondary:'Stock crítico · umbral de cinco unidades'}));
    if(this.selectedInsight==='margin')return this.lowMargin.map(a=>({name:a.name,primary:(((a.salePrice||0)-(a.acquisitionPrice||0))/(a.acquisitionPrice||1)*100).toFixed(1)+'%',secondary:'Costo '+this.currency(a.acquisitionPrice||0)+' · venta '+this.currency(a.salePrice||0)}));
    if(this.selectedInsight==='stagnant')return this.stagnant.map(a=>({name:a.name,primary:this.quantity(a.stock)+' '+a.measurementUnit,secondary:this.quantity(this.outflowFor(a.id))+' salidas durante el periodo · registrado hace '+this.daysSince(a.registrationDate)+' días'}));
    if(this.selectedInsight==='topProducts')return this.topProducts.map(x=>({name:x.article.name,primary:this.currency(x.value),secondary:this.quantity(this.outflows.filter(m=>m.articleId===x.article.id).reduce((sum,m)=>sum+(m.amount||0),0))+' unidades · periodo '+this.dateLabel}));
    return [];
  }
  trackById(_i:number,a:Article):number{return a.id;}
  trackByLabel(index:number,row:ChartRow):string{return row.label+'-'+index;}
}