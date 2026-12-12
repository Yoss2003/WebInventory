import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { forkJoin, of, catchError } from 'rxjs';
import { API_URL } from '../../core/config/api.config';
import { Article } from '../../core/models/article.model';
import { Movement } from '../../core/models/movement.model';
import { Employee } from '../../core/models/employee.model';
import { AccessService } from '../../core/services/access';
import { ArticleService } from '../../core/services/articles';
import { EmployeeService } from '../../core/services/employees';
import { InventoryContextService } from '../../core/services/inventory-context';
import { MovementService } from '../../core/services/movement';
import { ToastService } from '../../shared/toast/toast.service';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { UiSelectComponent, UiSelectOption } from '../../shared/ui/components/ui-select/ui-select.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { downloadXlsx } from '../../shared/utils/xlsx-export';
import { MatIconModule } from '@angular/material/icon';
import { MatNativeDateModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

type ReportKind = 'movements' | 'purchases' | 'employees' | 'audit';
interface AuditRow { id:number; logDate?:string|null; username:string; moduleName:string; actionName:string; detail?:string|null; }

@Component({
  selector:'app-reports', standalone:true,
  imports:[CommonModule,FormsModule,MatIconModule,MatNativeDateModule,MatDatepickerModule,MatFormFieldModule,MatInputModule,UiButtonDirective,UiControlDirective,UiPageHeadingComponent,UiSelectComponent,UiTablePanelComponent,UiPaginationComponent,UiTableEmptyRowComponent,UiTablePagingDirective],
  templateUrl:'./reports.html', styleUrl:'./reports.scss'
})
export class ReportsComponent implements OnInit {
  private readonly articlesApi=inject(ArticleService);
  private readonly movementsApi=inject(MovementService);
  private readonly employeesApi=inject(EmployeeService);
  private readonly access=inject(AccessService);
  private readonly http=inject(HttpClient);
  private readonly inventory=inject(InventoryContextService);
  private readonly toast=inject(ToastService);
  private readonly cdr=inject(ChangeDetectorRef);
  articles:Article[]=[];
  movements:Movement[]=[];
  employees:Employee[]=[];
  audit:AuditRow[]=[];
  loading=true;
  hasAuditPermission=false;
  selected:ReportKind='movements';
  fromDate=this.monthStart();
  toDate=this.localDate(new Date());
  fromDatePicker=this.dateValue(this.fromDate);
  toDatePicker=this.dateValue(this.toDate);
  private cachedReportRows:string[][]=[];
  page=1;
  pageSize=10;

  ngOnInit():void {
    this.access.me().subscribe({next:x=>{this.hasAuditPermission=(x.permissions||[]).includes('VIEW_MASTER_INVENTORY');this.load();},error:()=>this.load()});
  }
  private load():void {
    this.loading=true;
    forkJoin({articles:this.articlesApi.getArticles(),movements:this.movementsApi.getMovements(),employees:this.employeesApi.getEmployees().pipe(catchError(()=>of([]))),
      audit:this.hasAuditPermission?this.http.get<AuditRow[]>(`${API_URL}/HistoryLogs`).pipe(catchError(()=>of([]))):of([])})
      .subscribe({next:r=>{this.articles=r.articles;this.movements=r.movements;this.employees=r.employees;this.audit=r.audit;this.rebuildReportRows();this.loading=false;this.cdr.markForCheck();},
        error:()=>{this.loading=false;this.toast.error('No se pudieron cargar los datos para los reportes.');this.cdr.markForCheck();}});
  }
  get inventoryArticles():Article[]{return this.articles.filter(a=>a.inventoryId===this.inventory.activeInventoryId);}
  get inventoryMovements():Movement[]{const ids=new Set(this.inventoryArticles.map(a=>a.id));return this.movements.filter(m=>ids.has(m.articleId)&&this.inRange(m.movementDate));}
  get reportOptions():UiSelectOption[]{const options:UiSelectOption[]=[
    {value:'movements',label:'Movimientos e inventario'},
    {value:'purchases',label:'Compras e historial por proveedor'},
    {value:'employees',label:'Actividad por trabajador'}];
    if(this.hasAuditPermission)options.push({value:'audit',label:'Cambios y auditoría'});
    return options;
  }
  get tableHeaders():string[]{
    if(this.selected==='audit')return ['Fecha','Usuario','Módulo','Acción','Detalle'];
    if(this.selected==='employees')return ['Fecha','Trabajador','Puesto','Artículo','Código','Acción','Cantidad','Observación'];
    if(this.selected==='purchases')return ['Fecha','Artículo','Código','Cantidad','Unidad','Costo unitario','Total','Proveedor o destinatario','Observación'];
    return ['Fecha','Artículo','Código','Acción','Cantidad','Unidad','Destinatario','Observación'];
  }
  get reportRows():string[][]{return this.cachedReportRows;}
  private rebuildReportRows():void{
    if(this.selected==='audit'){
      this.cachedReportRows=this.audit.filter(x=>x.logDate&&this.inRange(x.logDate)).map(x=>[String(x.logDate),x.username,x.moduleName,x.actionName,x.detail||'']);
      return;
    }
    const articleIds=new Set(this.inventoryArticles.map(a=>a.id));
    const articles=new Map(this.articles.map(a=>[a.id,a]));
    const employees=new Map(this.employees.map(e=>[e.id,e]));
    this.cachedReportRows=this.movements.filter(m=>articleIds.has(m.articleId)&&this.inRange(m.movementDate)&&(this.selected!=='purchases'||m.actionId===1)).map(m=>{
      const a=articles.get(m.articleId);
      const employee=employees.get(m.employeeId||-1);
      const employeeName=employee?[employee.firstName,employee.lastName].filter(Boolean).join(' ')||employee.username||String(m.employeeId):String(m.employeeId??'');
      const position=employee?.jobPositionName||'';
      if(this.selected==='employees')return [String(m.movementDate),employeeName,position,a?.name||'',a?.code||'',m.actionId===1?'INGRESO':'SALIDA',String(m.amount??0),m.observation||''];
      if(this.selected==='purchases')return [String(m.movementDate),a?.name||'',a?.code||'',String(m.amount??0),a?.measurementUnit||'',String(a?.acquisitionPrice??0),String((m.amount??0)*(a?.acquisitionPrice??0)),m.recipient||'',m.observation||''];
      return [String(m.movementDate),a?.name||'',a?.code||'',m.actionId===1?'INGRESO':'SALIDA',String(m.amount??0),a?.measurementUnit||'',m.recipient||'',m.observation||''];
    });
    const lastPage=Math.max(1,Math.ceil(this.cachedReportRows.length/this.pageSize));
    this.page=Math.min(this.page,lastPage);
  }
  onReportChange(value:ReportKind):void{this.selected=value;this.page=1;this.rebuildReportRows();}
  get pageRows():string[][]{const start=(this.page-1)*this.pageSize;return this.reportRows.slice(start,start+this.pageSize);}
  get count():number{return this.reportRows.length;}
  dateValue(value:string):Date{return new Date(value+'T00:00:00');}
  updateDate(which:'from'|'to',value:Date|null):void{if(!value)return;const formatted=this.localDate(value);if(which==='from'){this.fromDate=formatted;this.fromDatePicker=value;}else{this.toDate=formatted;this.toDatePicker=value;}this.page=1;this.rebuildReportRows();}
  private inRange(value:string|Date):boolean{const d=new Date(value);return d>=new Date(this.fromDate+'T00:00:00')&&d<=new Date(this.toDate+'T23:59:59.999');}
  article(id:number):Article|undefined{return this.articles.find(a=>a.id===id);}
  employeeName(id?:number):string{const e=this.employees.find(x=>x.id===id);return e?[e.firstName,e.lastName].filter(Boolean).join(' ')||e.username||String(id):String(id??'');}
  employeePosition(id?:number):string{return this.employees.find(x=>x.id===id)?.jobPositionName||'';}
  export():void{
    downloadXlsx(`reporte-${this.selected}-${this.fromDate}-${this.toDate}`,this.selected,this.tableHeaders,this.reportRows);
  }
  refresh():void{this.load();}
  private monthStart():string{const d=new Date();return this.localDate(new Date(d.getFullYear(),d.getMonth(),1));}
  private localDate(d:Date):string{return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
}