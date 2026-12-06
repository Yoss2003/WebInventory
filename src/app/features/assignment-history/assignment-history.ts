import { CompanyDatePipe } from '../../shared/company-date.pipe';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiEmptyStateComponent } from '../../shared/ui/components/ui-empty-state.component';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { CleanArticleNamePipe } from '../../shared/clean-article-name.pipe';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ModalStandardService } from '../../shared/ui/services/modal-standard.service';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InvInfoTooltipDirective } from '../../shared/ui/directives/inv-info-tooltip.directive';
import { forkJoin } from 'rxjs';
import { AssignmentService, AssignedArticle } from '../../core/services/assignments';
import { AssignmentHistoryDialogComponent } from '../assignment-history-dialog/assignment-history-dialog';
import { UiSearchComponent } from '../../shared/ui/components/ui-search.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { ToastService } from '../../shared/toast/toast.service';

@Component({selector:'app-assignment-history',standalone:true,
  imports:[CompanyDatePipe, UiButtonDirective, UiEmptyStateComponent, UiPageHeadingComponent, CleanArticleNamePipe, CommonModule,FormsModule,MatIconModule,MatTooltipModule, InvInfoTooltipDirective,UiSearchComponent,UiTablePagingDirective, UiPaginationComponent, UiTablePanelComponent, UiTableEmptyRowComponent],
  templateUrl:'./assignment-history.html',styleUrl:'./assignment-history.scss'})
export class AssignmentHistoryComponent implements OnInit {
  private readonly api=inject(AssignmentService);
  private readonly toast=inject(ToastService);
  private readonly dialog=inject(MatDialog);
  private readonly modalStandards = inject(ModalStandardService);
  private readonly cdr=inject(ChangeDetectorRef);
  outgoing:AssignedArticle[]=[];received:AssignedArticle[]=[];
  currentTab:'history'|'received'='history';search='';
  page = 1;
  pageSize = 10;
  loading=false;hasLoaded=false;errorMessage='';
  get rows():AssignedArticle[]{return this.currentTab==='received'?this.received:this.outgoing;}
  get filteredRows():AssignedArticle[]{
    const query=this.search.trim().toLocaleLowerCase('es');
    if(!query)return this.rows;
    return this.rows.filter(r=>[r.articleName,r.articleCode,r.recipientName,r.observation||'',String(r.id)]
      .some(v=>v.toLocaleLowerCase('es').includes(query)));
  }
  get paginatedRows(): AssignedArticle[] { const start = (this.page - 1) * this.pageSize; return this.filteredRows.slice(start, start + this.pageSize); }
  get pendingQuantity():number{return this.outgoing.reduce((n,a)=>n+Number(a.remainingQuantity),0);}
  get activeAssignments():number{return this.outgoing.filter(a=>a.remainingQuantity>0).length;}
  get distinctArticles():number{return new Set(this.outgoing.map(r=>r.articleId)).size;}
  ngOnInit():void{this.loadHistory();}
  loadHistory():void{
    if(this.loading)return;
    this.loading=true;this.errorMessage='';this.cdr.markForCheck();
    forkJoin({outgoing:this.api.outgoing(),received:this.api.received()}).subscribe({
      next:({outgoing,received})=>{
        this.outgoing=outgoing;this.received=received;
        this.loading=false;this.hasLoaded=true;this.cdr.markForCheck();
      },error:err=>{
        this.loading=false;this.hasLoaded=true;
        this.errorMessage=String(err?.error?.error??'No se pudieron actualizar las asignaciones. Los datos anteriores pueden estar desactualizados.');
        this.toast.error(this.errorMessage, 'Historial de asignaciones');
        this.cdr.markForCheck();
      }
    });
  }
  openDetail(row: AssignedArticle): void {
    const ref = this.modalStandards.open(AssignmentHistoryDialogComponent, 'detail', {
      panelClass: ['assignment-history-dialog-panel', 'inv-seven-modal', 'inv-modal--wide'],
      data: row,
      width: 'min(1080px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      autoFocus: false
    });
    ref.afterClosed().subscribe(changed => { if (changed) this.loadHistory(); });
  }

  switchAssignmentTab(tab: 'history' | 'received'): void {
    if (this.currentTab === tab) return;

    const update = () => {
      this.currentTab = tab;
      this.search = '';
      this.cdr.detectChanges();
    };

    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => unknown;
    };

    if (doc.startViewTransition) {
      doc.startViewTransition(update);
    } else {
      update();
    }
  }
}
