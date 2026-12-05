import { UiEmptyStateComponent } from '../../../shared/ui/components/ui-empty-state.component';
import { UiStatusComponent } from '../../../shared/ui/components/ui-status.component';
import { UiTableActionDirective } from '../../../shared/ui/directives/ui-table-action.directive';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../../shared/ui/components/ui-page-heading.component';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, PLATFORM_ID, effect, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../../shared/money.pipe';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { forkJoin, filter, take, catchError, of } from 'rxjs';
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
import { UserPreferencesService } from '../../../core/services/user-preferences';
import { LoadingIndicatorComponent } from '../../../shared/loading/loading-indicator';

interface ArticleRow extends Article { categoryName: string; brandName: string; }
import { UiSearchComponent } from '../../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../../shared/ui/directives/ui-table-paging.directive';

@Component({selector:'app-article-list',standalone:true,
  imports:[MoneyPipe, UiEmptyStateComponent, UiStatusComponent, UiTableActionDirective, UiButtonDirective, UiPageHeadingComponent, CommonModule,FormsModule,MatIconModule,UiSearchComponent,UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent, LoadingIndicatorComponent],
  templateUrl:'./article-list.html',styleUrl:'./article-list.scss'})
export class ArticleListComponent implements OnInit, OnDestroy {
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
  private readonly preferences = inject(UserPreferencesService);
  private readonly preferenceEffect = effect(() => {
    const show = this.preferences.currentPreferences()?.showThumbnails ?? true;
    if (show !== this.showThumbnails) {
      this.showThumbnails = show;
      this.loadVisibleThumbnails();
    }
  });
  dataSource:ArticleRow[]=[];
  search='';showInactive=false;loading=false;hasLoaded=false;error='';
  page = 1;
  pageSize = 10;
  downloadingTemplate = false;
  exportingArticles = false;
  showThumbnails = true;
  readonly thumbnailUrls = new Map<number, string>();
  readonly thumbnailKinds = new Map<number, 'image' | 'pdf'>();
  readonly thumbnailLoading = new Set<number>();
  readonly thumbnailFailed = new Set<number>();
  private thumbnailGeneration = 0;
  get hasOperationalInventory(): boolean { return this.inventoryContext.activeInventoryId !== null; }
  get filtered():ArticleRow[]{
    const q=this.search.trim().toLocaleLowerCase('es');
    return this.dataSource.filter(a=>(this.showInactive||a.isActive)&&
      (!q||[a.code,a.name,a.model,a.categoryName,a.brandName,a.barcode??''].some(s=>String(s).toLocaleLowerCase('es').includes(q))));
  }
  get visible(): ArticleRow[] { const start = (this.page - 1) * this.pageSize; return this.filtered.slice(start, start + this.pageSize); }
  ngOnInit():void{this.inventoryContext.activeInventoryId$.pipe(filter(id=>id!==null),take(1)).subscribe(()=>this.load());}
  ngOnDestroy(): void {
    this.clearThumbnailResources();
  }

  onSearchChange(value: string): void {
    this.search = value;
    this.page = 1;
    this.loadVisibleThumbnails();
  }

  onShowInactiveChange(checked: boolean): void {
    this.showInactive = checked;
    this.page = 1;
    this.loadVisibleThumbnails();
  }

  changePage(page: number): void {
    this.page = page;
    this.loadVisibleThumbnails();
  }

  changePageSize(pageSize: number): void {
    this.pageSize = pageSize;
    this.page = 1;
    this.loadVisibleThumbnails();
  }

  private clearThumbnailResources(): void {
    this.thumbnailGeneration++;
    for (const url of this.thumbnailUrls.values()) URL.revokeObjectURL(url);
    this.thumbnailUrls.clear();
    this.thumbnailKinds.clear();
    this.thumbnailLoading.clear();
    this.thumbnailFailed.clear();
  }

  private loadVisibleThumbnails(): void {
    this.clearThumbnailResources();
    if (!this.showThumbnails || !this.isBrowser) return;

    const generation = this.thumbnailGeneration;
    for (const article of this.visible) {
      if (!article.mainPhotoPath) continue;
      this.thumbnailLoading.add(article.id);
      this.articles.getMedia(article.id, 'photo').subscribe({
        next: blob => {
          if (generation !== this.thumbnailGeneration) return;
          this.thumbnailLoading.delete(article.id);
          if (blob.type === 'application/pdf') {
            this.thumbnailKinds.set(article.id, 'pdf');
          } else if (blob.type.startsWith('image/')) {
            this.thumbnailKinds.set(article.id, 'image');
            this.thumbnailUrls.set(article.id, URL.createObjectURL(blob));
          } else {
            this.thumbnailFailed.add(article.id);
          }
          this.cdr.markForCheck();
        },
        error: () => {
          if (generation !== this.thumbnailGeneration) return;
          this.thumbnailLoading.delete(article.id);
          this.thumbnailFailed.add(article.id);
          this.cdr.markForCheck();
        }
      });
    }
  }

  load():void{
    if(this.loading)return;
    this.clearThumbnailResources();
    this.loading=true;
    this.error='';
    this.cdr.markForCheck();
    let categoriesUnavailable = false;
    let brandsUnavailable = false;
    forkJoin({
      articles: this.articles.getArticles(),
      categories: this.categories.getCategories().pipe(catchError(() => {
        categoriesUnavailable = true;
        return of([]);
      })),
      brands: this.brands.getBrands().pipe(catchError(() => {
        brandsUnavailable = true;
        return of([]);
      }))
    }).subscribe({
      next: ({ articles, categories, brands }) => {
        const categoryNames = new Map(categories.map(c => [c.id, c.name]));
        const brandNames = new Map(brands.map(b => [b.id, b.name]));
        this.dataSource = articles
          .filter(article => article.inventoryId === this.inventoryContext.activeInventoryId)
          .map(article => ({
            ...article,
            categoryName: categoryNames.get(article.categoryId) || `#${article.categoryId}`,
            brandName: brandNames.get(Number(article.brandId)) || '—'
          }));
        this.loading = false;
        this.hasLoaded = true;
        this.loadVisibleThumbnails();
        if (categoriesUnavailable || brandsUnavailable) {
          this.toast.warning(
            'Los artículos se cargaron, pero no fue posible consultar todos los catálogos de referencia. Algunos nombres pueden mostrarse como identificadores.',
            'Catálogos incompletos'
          );
        }
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.hasLoaded = true;
        this.clearThumbnailResources();
        this.error = String(err?.error?.error || 'No se pudieron cargar los artículos del inventario.');
        this.toast.error(this.error, 'Catálogo de artículos');
        this.cdr.markForCheck();
      }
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
