import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { forkJoin } from 'rxjs';
import { Article } from '../../core/models/article.model';
import { Movement } from '../../core/models/movement.model';
import { ArticleService } from '../../core/services/articles';
import { InventoryContextService } from '../../core/services/inventory-context';
import { MovementService } from '../../core/services/movement';
import { ToastService } from '../../shared/toast/toast.service';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { MatIconModule } from '@angular/material/icon';

@Component({selector:'app-analytics',standalone:true,imports:[CommonModule,MatIconModule,UiButtonDirective,UiPageHeadingComponent],templateUrl:'./analytics.html',styleUrl:'./analytics.scss'})
export class AnalyticsComponent implements OnInit {
  private readonly articlesApi=inject(ArticleService);private readonly movementsApi=inject(MovementService);
  private readonly inventory=inject(InventoryContextService);private readonly toast=inject(ToastService);private readonly cdr=inject(ChangeDetectorRef);
  articles:Article[]=[];movements:Movement[]=[];loading=true;viewMode:'cards'|'charts'='cards';
  ngOnInit():void{this.load();}
  load():void{this.loading=true;forkJoin({articles:this.articlesApi.getArticles(),movements:this.movementsApi.getMovements()}).subscribe({next:r=>{this.articles=r.articles;this.movements=r.movements;this.loading=false;this.cdr.markForCheck();},error:()=>{this.loading=false;this.toast.error('No se pudo cargar el análisis del inventario.');this.cdr.markForCheck();}});}
  get inventoryArticles():Article[]{return this.articles.filter(a=>a.inventoryId===this.inventory.activeInventoryId&&a.isActive);}
  get inventoryMovements():Movement[]{const ids=new Set(this.inventoryArticles.map(a=>a.id));return this.movements.filter(m=>ids.has(m.articleId));}
  get capital():number{return this.inventoryArticles.reduce((sum,a)=>sum+a.stock*(a.acquisitionPrice||0),0);}
  get losses():number{return this.inventoryMovements.filter(m=>m.actionId===2&&this.daysAgo(m.movementDate)<=30).reduce((sum,m)=>sum+(m.amount||0)*(this.article(m.articleId)?.acquisitionPrice||0),0);}
  get critical():Article[]{return this.inventoryArticles.filter(a=>a.stock<=5).sort((a,b)=>a.stock-b.stock);}
  get lowMargin():Article[]{return this.inventoryArticles.filter(a=>!!a.acquisitionPrice&&!!a.salePrice&&(a.salePrice-a.acquisitionPrice)/a.acquisitionPrice<.15);}
  get stagnant():Article[]{return this.inventoryArticles.filter(a=>this.daysSince(a.registrationDate)>30&&a.stock>=5&&this.outflow30(a.id)<(String(a.measurementUnit).toLowerCase().includes('kg')?8:5));}
  get topProducts():{article:Article;value:number}[]{return this.inventoryArticles.map(article=>({article,value:this.inventoryMovements.filter(m=>m.articleId===article.id&&m.actionId===2&&this.daysAgo(m.movementDate)<=30).reduce((s,m)=>s+(m.amount||0)*(m.salePrice||article.salePrice||0),0)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value).slice(0,5);}
  article(id:number):Article|undefined{return this.articles.find(a=>a.id===id);}
  private outflow30(id:number):number{return this.inventoryMovements.filter(m=>m.articleId===id&&m.actionId===2&&this.daysAgo(m.movementDate)<=30).reduce((s,m)=>s+(m.amount||0),0);}
  private daysAgo(value:string|Date):number{return Math.floor((Date.now()-new Date(value).getTime())/86400000);}
  private daysSince(value?:string):number{return value?this.daysAgo(value):0;}
  get movementTrend():{label:string;value:number}[]{
    const today=new Date();
    return Array.from({length:7},(_,index)=>{
      const day=new Date(today.getFullYear(),today.getMonth(),today.getDate()-6+index);
      const key=this.dateKey(day);
      const value=this.inventoryMovements.filter(m=>m.actionId===2&&this.dateKey(new Date(m.movementDate))===key)
        .reduce((sum,m)=>sum+(m.amount||0),0);
      return {label:day.toLocaleDateString('es-PE',{weekday:'short'}),value};
    });
  }
  get movementLinePoints():string{return this.movementTrend.map((point,index)=>`${this.chartX(index)},${this.chartY(point.value)}`).join(' ');}
  chartX(index:number):number{return this.movementTrend.length<=1?300:index*600/(this.movementTrend.length-1);}
  chartY(value:number):number{const max=Math.max(1,...this.movementTrend.map(point=>point.value));return 150-(value/max)*125;}
  barWidth(value:number):number{const max=Math.max(1,...this.topProducts.map(item=>item.value));return Math.max(1,value/max*100);}
  private dateKey(date:Date):string{return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
  trackById(_i:number,a:Article):number{return a.id;}
}
