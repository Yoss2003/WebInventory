import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { animate, style, transition, trigger } from '@angular/animations';
import { MatIconModule } from '@angular/material/icon';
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
import { downloadXlsx } from '../../shared/utils/xlsx-export';

interface KardexRow { movement: Movement; balance: number; }
interface KardexGroup { article: Article; rows: KardexRow[]; }
@Component({selector:'app-kardex',standalone:true,imports:[CommonModule,FormsModule,MatIconModule,UiButtonDirective,UiControlDirective,UiPageHeadingComponent],templateUrl:'./kardex.html',styleUrl:'./kardex.scss',animations:[trigger('detailExpand',[transition(':enter',[style({height:'0px',opacity:0,overflow:'hidden'}),animate('225ms cubic-bezier(0.4,0.0,0.2,1)',style({height:'*',opacity:1}))]),transition(':leave',[animate('225ms cubic-bezier(0.4,0.0,0.2,1)',style({height:'0px',opacity:0}))])])]})
export class KardexComponent implements OnInit {
  private readonly articlesApi=inject(ArticleService);
  private readonly movementsApi=inject(MovementService);
  private readonly inventory=inject(InventoryContextService);
  private readonly toast=inject(ToastService);
  private readonly cdr=inject(ChangeDetectorRef);
  articles:Article[]=[];
  movements:Movement[]=[];
  loading=true;
  search='';
  selectedIds=new Set<number>();
  expandedIds=new Set<number>();
  groups:KardexGroup[]=[];
  ngOnInit():void { this.load(); }
  load():void {
    this.loading=true;
    forkJoin({articles:this.articlesApi.getArticles(),movements:this.movementsApi.getMovements()}).subscribe({
      next:r=>{this.articles=r.articles;this.movements=r.movements;this.rebuildGroups();this.loading=false;this.cdr.markForCheck();},
      error:()=>{this.loading=false;this.toast.error('No se pudo cargar el Kárdex.');this.cdr.markForCheck();}
    });
  }
  private rebuildGroups():void {
    const activeId=this.inventory.activeInventoryId;
    const byArticle=new Map<number,Movement[]>();
    for(const movement of this.movements){
      const history=byArticle.get(movement.articleId)||[];
      history.push(movement);
      byArticle.set(movement.articleId,history);
    }
    this.groups=this.articles.filter(a=>a.inventoryId===activeId&&a.isActive).map(article=>{
      const history=(byArticle.get(article.id)||[]).slice().sort((a,b)=>{
        const dateA=new Date(a.movementDate).getTime(),dateB=new Date(b.movementDate).getTime();
        return dateA-dateB||(a.id||0)-(b.id||0);
      });
      let balance=0;
      const rows=history.map(m=>{
        balance+=m.actionId===2?-Math.abs(m.amount||0):Math.abs(m.amount||0);
        return {movement:m,balance};
      }).reverse();
      return {article,rows};
    }).sort((a,b)=>a.article.name.localeCompare(b.article.name,'es'));
  }
  get filteredGroups():KardexGroup[]{
    const term=this.search.trim().toLocaleLowerCase('es');
    return term?this.groups.filter(g=>[g.article.name,g.article.code,g.article.barcode||''].some(v=>v.toLocaleLowerCase('es').includes(term))):this.groups;
  }
  get selectedCount():number{return this.selectedIds.size;}
  isSelected(id:number):boolean{return this.selectedIds.has(id);}
  toggleSelected(id:number):void {this.selectedIds.has(id)?this.selectedIds.delete(id):this.selectedIds.add(id);}
  toggleExpanded(id:number):void {this.expandedIds.has(id)?this.expandedIds.delete(id):this.expandedIds.add(id);}
  selectVisible():void {const visible=this.filteredGroups;if(!visible.length)return;if(visible.every(g=>this.selectedIds.has(g.article.id)))visible.forEach(g=>this.selectedIds.delete(g.article.id));else visible.forEach(g=>this.selectedIds.add(g.article.id));}
  trackGroup(_index:number,group:KardexGroup):number{return group.article.id;}
  export(selectedOnly:boolean):void {
    const groups=selectedOnly?this.groups.filter(g=>this.selectedIds.has(g.article.id)):this.groups;
    if(!groups.length){this.toast.info('Selecciona al menos un artículo para exportar.');return;}
    const rows=groups.flatMap(g=>g.rows.map(({movement,balance})=>[
      g.article.name,g.article.code,g.article.barcode||'',String(movement.movementDate),
      movement.actionId===1?'INGRESO':'SALIDA',movement.amount,g.article.measurementUnit,balance,
      g.article.stock,movement.recipient||'',movement.observation||''
    ]));
    downloadXlsx('kardex-'+(selectedOnly?'seleccion':'completo')+'-'+this.dateStamp(),'Kárdex',
      ['Artículo','Código','Código de barras','Fecha','Movimiento','Cantidad','Unidad','Saldo tras movimiento','Stock actual','Destinatario','Observación'],rows);
  }
  articleName(article:Article):string{return article.name||'Sin nombre';}
  private dateStamp():string{return new Date().toISOString().slice(0,10);}
}
