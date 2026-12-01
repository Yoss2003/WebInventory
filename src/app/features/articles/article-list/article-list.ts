import { UiEmptyStateComponent } from '../../../shared/ui/components/ui-empty-state.component';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import { UiTableActionDirective } from '../../../shared/ui/directives/ui-table-action.directive';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../../shared/ui/components/ui-page-heading.component';
import { ChangeDetectorRef, Component, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../../shared/money.pipe';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin, filter, take } from 'rxjs';
import { ConfirmationDialogService } from '../../../shared/confirm-dialog/confirmation-dialog.service';
import { ArticleService } from '../../../core/services/articles';
import { InventoryContextService } from '../../../core/services/inventory-context';
import { CategoryService } from '../../../core/services/category';
import { BrandService } from '../../../core/services/brands';
import { Article } from '../../../core/models/article.model';
import { ArticleDetailDialogComponent } from '../article-detail-dialog/article-detail-dialog';
import { ArticleFormComponent } from '../article-form/article-form';
import { ArticleImportDialogComponent } from '../article-import-dialog/article-import-dialog';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';

interface ArticleRow extends Article { categoryName: string; brandName: string; }
import { UiSearchComponent } from '../../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTablePagingDirective } from '../../../shared/ui/directives/ui-table-paging.directive';

@Component({selector:'app-article-list',standalone:true,
  imports:[MoneyPipe, UiEmptyStateComponent, UiStatusComponent, UiTableActionDirective, UiButtonDirective, UiPageHeadingComponent, CommonModule,FormsModule,MatIconModule,UiSearchComponent,UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent],
  templateUrl:'./article-list.html',styleUrl:'./article-list.scss'})
export class ArticleListComponent implements OnInit {
  private readonly articles=inject(ArticleService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly inventoryContext=inject(InventoryContextService);
  private readonly categories=inject(CategoryService);
  private readonly brands=inject(BrandService);
  private readonly modalStandards=inject(ModalStandardService);
  private readonly confirms=inject(ConfirmationDialogService);
  private readonly cdr=inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  dataSource:ArticleRow[]=[];
  search='';showInactive=false;loading=false;hasLoaded=false;error='';
  page = 1;
  pageSize = 10;
  downloadingTemplate = false;
  exportingArticles = false;
  get hasOperationalInventory(): boolean { return this.inventoryContext.activeInventoryId !== null; }
  get filtered():ArticleRow[]{
    const q=this.search.trim().toLocaleLowerCase('es');
    return this.dataSource.filter(a=>(this.showInactive||a.isActive)&&
      (!q||[a.code,a.name,a.model,a.categoryName,a.brandName,a.barcode??''].some(s=>String(s).toLocaleLowerCase('es').includes(q))));
  }
  get visible(): ArticleRow[] { const start = (this.page - 1) * this.pageSize; return this.filtered.slice(start, start + this.pageSize); }
  ngOnInit():void{this.inventoryContext.activeInventoryId$.pipe(filter(id=>id!==null),take(1)).subscribe(()=>this.load());}
  load():void{
    if(this.loading)return;
    this.loading=true;
    this.error='';
    this.cdr.markForCheck();
    forkJoin({articles:this.articles.getArticles(),categories:this.categories.getCategories(),brands:this.brands.getBrands()}).subscribe({
      next:({articles,categories,brands})=>{
        const cm=new Map(categories.map(c=>[c.id,c.name]));
        const bm=new Map(brands.map(b=>[b.id,b.name]));
        this.dataSource=articles.filter(a=>a.inventoryId===this.inventoryContext.activeInventoryId).map(a=>({...a,categoryName:cm.get(a.categoryId)||`#${a.categoryId}`,brandName:bm.get(Number(a.brandId))||'—'}));
        this.loading=false;this.hasLoaded=true;this.cdr.markForCheck();
      },error:err=>{this.loading=false;this.hasLoaded=true;this.error=String(err?.error?.error??'No se pudo cargar el catálogo. Los datos anteriores pueden estar desactualizados.');this.cdr.markForCheck();}
    });
  }
  downloadTemplate(): void {
    const inventoryId = this.inventoryContext.activeInventoryId;
    if (!inventoryId || this.downloadingTemplate) return;

    this.downloadingTemplate = true;
    this.articles.downloadImportTemplate(inventoryId).subscribe({
      next: response => {
        this.downloadingTemplate = false;
        this.downloadResponseFile(
          response,
          'omnistock_plantilla_articulos_inv' + inventoryId + '.xlsx'
        );
        this.toast.success('La plantilla de artículos se descargó correctamente.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.downloadingTemplate = false;
        this.toast.error(String(error?.error?.error || 'No se pudo descargar la plantilla de artículos.'));
        this.cdr.markForCheck();
      }
    });
  }

  importExcel(): void {
    const inventoryId = this.inventoryContext.activeInventoryId;
    if (!inventoryId) {
      this.toast.warning('Selecciona un inventario operativo antes de importar artículos.');
      return;
    }

    const ref = this.modalStandards.open(
      ArticleImportDialogComponent,
      'wizard',
      {
        data: { inventoryId },
        width: 'min(1180px, calc(100vw - 24px))',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        disableClose: true
      }
    );
    ref.afterClosed().subscribe(changed => {
      if (changed) this.load();
    });
  }

  exportExcel(): void {
    const inventoryId = this.inventoryContext.activeInventoryId;
    if (!inventoryId || this.exportingArticles) return;

    this.exportingArticles = true;
    this.articles.exportArticles(inventoryId).subscribe({
      next: response => {
        this.exportingArticles = false;
        this.downloadResponseFile(
          response,
          'omnistock_exportacion_articulos_inv' + inventoryId + '.xlsx'
        );
        this.toast.success('La exportación de artículos se descargó correctamente.');
        this.cdr.markForCheck();
      },
      error: error => {
        this.exportingArticles = false;
        this.toast.error(String(error?.error?.error || 'No se pudo exportar el inventario.'));
        this.cdr.markForCheck();
      }
    });
  }

  private downloadResponseFile(
    response: { body: Blob | null; headers: { get(name: string): string | null } },
    fallbackName: string
  ): void {
    if (!this.isBrowser || !response.body) return;

    const disposition = response.headers.get('content-disposition') ?? '';
    const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
    let fileName = plainName || fallbackName;
    if (encodedName) {
      try {
        fileName = decodeURIComponent(encodedName);
      } catch {
        fileName = plainName || fallbackName;
      }
    }
    const url = URL.createObjectURL(response.body);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  showDetail(row: ArticleRow): void {
    const inv = this.inventoryContext.options.find(i => Number(i.id) === Number(row.inventoryId)) as
      { name?: string; inventoryName?: string } | undefined;
    const inventoryName = inv?.name || inv?.inventoryName || undefined;

    const ref = this.modalStandards.open(ArticleDetailDialogComponent, 'detail', {
      panelClass: ['inv-seven-modal', 'article-detail-wide-modal'],
      data: {
        id: row.id,
        articleName: row.name,
        categoryName: row.categoryName,
        brandName: row.brandName,
        inventoryName
      },
      width: 'min(1380px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)'
    });
    ref.afterClosed().subscribe(changed => {
      if (changed || ref.componentInstance?.hasChanges) this.load();
    });
  }
  create():void {this.openEditor(null);}
  edit(row:ArticleRow,event:Event):void {event.stopPropagation();if(row.isActive)this.openEditor(row.id);}
  private openEditor(id:number|null):void {
    const dialogRef=this.modalStandards.open(ArticleFormComponent,'mainForm',{data:{id},width:'min(1080px, calc(100vw - 24px))',maxWidth:'calc(100vw - 24px)',maxHeight:'calc(100dvh - 24px)',disableClose:true});
    dialogRef.afterClosed().subscribe(changed=>{if(changed)this.load();});
  }
  delete(row:ArticleRow,event:Event):void {
    event.stopPropagation();
    if(!row.isActive)return;
    this.confirms.confirm({
      title:'Desactivar artículo',
      message:`¿Desactivar «${row.name}»? Se conservará su historial. Comprueba el stock y las asignaciones pendientes.`,
      confirmLabel:'Desactivar',tone:'danger',icon:'inventory_2'
    }).subscribe(confirmed=>{
      if(!confirmed || !row.isActive)return;
      this.articles.deleteArticle(row.id).subscribe({
        next: () => {
          this.toast.success('Artículo desactivado.');
          this.load();
        },
        error: err => this.toast.error(String(err?.error?.error || 'No se pudo desactivar el artículo. Verifica el stock y sus asignaciones.'))
      });
    });
  }
}
