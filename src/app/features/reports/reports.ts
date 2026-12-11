import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { forkJoin, of, catchError } from 'rxjs';
import { API_URL } from '../../core/config/api.config';
import { Article } from '../../core/models/article.model';
import { Movement } from '../../core/models/movement.model';
import { AccessService } from '../../core/services/access';
import { ArticleService } from '../../core/services/articles';
import { InventoryContextService } from '../../core/services/inventory-context';
import { MovementService } from '../../core/services/movement';
import { EmployeeService } from '../../core/services/employees';
import { Employee } from '../../core/models/employee.model';
import { ToastService } from '../../shared/toast/toast.service';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../shared/ui/directives/ui-control.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { MatIconModule } from '@angular/material/icon';

type ReportKind = 'movements' | 'purchases' | 'employees' | 'audit';
interface AuditRow { id:number; logDate?:string|null; username:string; moduleName:string; actionName:string; detail?:string|null; }

@Component({
  selector:'app-reports', standalone:true,
  imports:[CommonModule,FormsModule,MatIconModule,UiButtonDirective,UiControlDirective,UiPageHeadingComponent],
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

  ngOnInit():void {
    this.access.me().subscribe({next:x=>{this.hasAuditPermission=(x.permissions||[]).includes('VIEW_MASTER_INVENTORY');this.load();},error:()=>this.load()});
  }
  private load():void {
    this.loading=true;
    forkJoin({articles:this.articlesApi.getArticles(),movements:this.movementsApi.getMovements(),employees:this.employeesApi.getEmployees().pipe(catchError(()=>of([]))),
      audit:this.hasAuditPermission?this.http.get<AuditRow[]>(`${API_URL}/HistoryLogs`).pipe(catchError(()=>of([]))):of([])})
      .subscribe({next:r=>{this.articles=r.articles;this.movements=r.movements;this.employees=r.employees;this.audit=r.audit;this.loading=false;this.cdr.markForCheck();},
        error:()=>{this.loading=false;this.toast.error('No se pudieron cargar los datos para los reportes.');this.cdr.markForCheck();}});
  }
  get inventoryArticles():Article[]{return this.articles.filter(a=>a.inventoryId===this.inventory.activeInventoryId);}
  get inventoryMovements():Movement[]{const ids=new Set(this.inventoryArticles.map(a=>a.id));return this.movements.filter(m=>ids.has(m.articleId)&&this.inRange(m.movementDate));}
  get reportOptions():{id:ReportKind;label:string}[]{const options:[ReportKind,string][]=[['movements','Movimientos e inventario'],['purchases','Compras e historial por proveedor'],['employees','Actividad por trabajador']];if(this.hasAuditPermission)options.push(['audit','Cambios y auditoría']);return options.map(([id,label])=>({id,label}));}
  private inRange(value:string|Date):boolean{const d=new Date(value);return d>=new Date(this.fromDate+'T00:00:00')&&d<=new Date(this.toDate+'T23:59:59.999');}
  article(id:number):Article|undefined{return this.articles.find(a=>a.id===id);}
  employeeName(id?:number):string{const e=this.employees.find(x=>x.id===id);return e?[e.firstName,e.lastName].filter(Boolean).join(' ')||e.username||String(id):String(id??'');}
  employeePosition(id?:number):string{return this.employees.find(x=>x.id===id)?.jobPositionName||'';}
  get count():number{return this.selected==='audit'?this.audit.filter(x=>x.logDate&&this.inRange(x.logDate)).length:this.inventoryMovements.filter(m=>this.selected!=='purchases'||m.actionId===1).length;}
  export():void {
    const rows:string[][]=[];
    if(this.selected==='audit') {
      rows.push(['Fecha','Usuario','Módulo','Acción','Detalle']);
      this.audit.filter(x=>x.logDate&&this.inRange(x.logDate)).forEach(x=>rows.push([String(x.logDate),x.username,x.moduleName,x.actionName,x.detail||'']));
    } else {
      const subset=this.inventoryMovements.filter(m=>this.selected!=='purchases'||m.actionId===1);
      rows.push(this.selected==='employees'?['Fecha','Trabajador','Puesto','Artículo','Código','Acción','Cantidad','Observación']:this.selected==='purchases'?['Fecha','Artículo','Código','Cantidad','Unidad','Costo unitario','Total','Proveedor o destinatario','Observación']:['Fecha','Artículo','Código','Acción','Cantidad','Unidad','Destinatario','Observación']);
      subset.forEach(m=>{const a=this.article(m.articleId);rows.push(this.selected==='employees'?
        [String(m.movementDate),this.employeeName(m.employeeId),this.employeePosition(m.employeeId),a?.name||'',a?.code||'',m.actionId===1?'INGRESO':'SALIDA',String(m.amount??0),m.observation||'']:
        this.selected==='purchases'?[String(m.movementDate),a?.name||'',a?.code||'',String(m.amount??0),a?.measurementUnit||'',String(a?.acquisitionPrice??0),String((m.amount??0)*(a?.acquisitionPrice??0)),m.recipient||'',m.observation||'']:[String(m.movementDate),a?.name||'',a?.code||'',m.actionId===1?'INGRESO':'SALIDA',String(m.amount??0),a?.measurementUnit||'',m.recipient||'',m.observation||'']);});
    }
    const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=`reporte-${this.selected}-${this.fromDate}-${this.toDate}.csv`;a.click();URL.revokeObjectURL(url);
  }
  refresh():void{this.load();}
  private monthStart():string{const d=new Date();return this.localDate(new Date(d.getFullYear(),d.getMonth(),1));}
  private localDate(d:Date):string{return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
}
