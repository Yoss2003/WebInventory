import { CompanyDatePipe } from '../../shared/company-date.pipe';
import { UiButtonDirective } from '../../shared/ui/directives/ui-button.directive';
import { UiPageHeadingComponent } from '../../shared/ui/components/ui-page-heading.component';
import { UiPaginationComponent } from '../../shared/ui/components/ui-pagination/ui-pagination.component';
import { UiEmptyStateComponent } from '../../shared/ui/components/ui-empty-state.component';
import { UiTablePanelComponent } from '../../shared/ui/components/ui-table-panel/ui-table-panel.component';
import { UiTableEmptyRowComponent } from '../../shared/ui/components/ui-table-empty-row.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../shared/ui/components/ui-select/ui-select.component';
import { UiTablePagingDirective } from '../../shared/ui/directives/ui-table-paging.directive';
import { CleanArticleNamePipe } from '../../shared/clean-article-name.pipe';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpParams } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { provideNativeDateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { MasterHistoryService } from '../../core/services/master-history';
import { ToastService } from '../../shared/toast/toast.service';

interface MasterMovementRow {
  id: number;
  movementDate: string;
  actionId: number;
  amount: number | null;
  employeeId: number | null;
  observation: string | null;
  inventoryId: number;
  inventoryName: string;
  userId: number;
  username: string;
  actorUserId?: number | null;
  articleId: number;
  articleName: string;
  articleCode: string;
}

interface MasterHistoryResponse {
  items: MasterMovementRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface HistoryInventory {
  id: number;
  inventoryName: string;
  alias?: string | null;
  userId: number;
  isMaster: boolean;
}

interface HistoryUser {
  id: number;
  username: string;
  firstName?: string;
  lastName?: string;
}

@Component({
  selector: 'app-master-history',
  standalone: true,
  imports: [CompanyDatePipe, 
    UiButtonDirective,
    UiPageHeadingComponent,
    UiSelectComponent,
    UiTablePanelComponent,
    UiTableEmptyRowComponent,
    UiEmptyStateComponent,
    UiTablePagingDirective, UiPaginationComponent,
    CleanArticleNamePipe,
    CommonModule,
    FormsModule,
    MatIconModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  providers: [provideNativeDateAdapter(), { provide: MAT_DATE_LOCALE, useValue: 'es-PE' }],
  templateUrl: './master-history.html',
  styleUrl: './master-history.scss'
})
export class MasterHistoryComponent implements OnInit {
  private readonly historyApi = inject(MasterHistoryService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  inventoryOptions: HistoryInventory[] = [];
  userOptions: HistoryUser[] = [];
  inventorySelectOptions: UiSelectOption[] = [{ value: '', label: 'Todos' }];
  userSelectOptions: UiSelectOption[] = [{ value: '', label: 'Todos' }];

  private rebuildSelectOptions(): void {
    this.userSelectOptions = [
      { value: '', label: 'Todos' },
      ...this.userOptions.map(item => ({
        value: String(item.id),
        label: this.userLabel(item)
      }))
    ];
    this.inventorySelectOptions = [
      { value: '', label: 'Todos' },
      ...this.inventoryOptions.map(item => ({
        value: String(item.id),
        label: this.inventoryLabel(item)
      }))
    ];
  }
  readonly actionSelectOptions: UiSelectOption[] = [
    { value: '', label: 'Todos' },
    { value: '1', label: 'Entradas' },
    { value: '2', label: 'Salidas' },
    { value: '3', label: 'Custodias' }
  ];

  updateFilter(field: 'inventoryId' | 'userId' | 'actorUserId' | 'actionId', value: UiSelectValue): void {
    this[field] = value == null ? '' : String(value);
  }
  optionsError = '';
  items: MasterMovementRow[] = [];
  total = 0;
  loading = false;
  hasLoaded = false;
  page = 1;
  pageSize = 10;
  inventoryId = '';
  userId = '';
  actorUserId = '';
  actionId = '';
  from = '';
  to = '';
  error = '';

  // Mantener referencias estables: Angular Material recibe estos valores en cada
  // ciclo de detección y no debe recibir una instancia Date nueva continuamente.
  fromDate: Date | null = null;
  toDate: Date | null = null;

  setFromDate(date: Date | null): void {
    this.fromDate = date;
    this.from = this.dateOnly(date);
  }

  setToDate(date: Date | null): void {
    this.toDate = date;
    this.to = this.dateOnly(date);
  }

  private dateOnly(date: Date | null): string {
    if (!date || Number.isNaN(date.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  ngOnInit(): void {
    this.loadFilterOptions();
    this.load();
  }

  userLabel(user: HistoryUser): string {
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    return name && name.toLocaleLowerCase('es') !== user.username.toLocaleLowerCase('es')
      ? name + ' (' + user.username + ')'
      : user.username;
  }

  inventoryLabel(inventory: HistoryInventory): string {
    const name = (inventory.alias || inventory.inventoryName || 'Sin nombre').trim();
    const owner = this.userOptions.find(x => x.id === inventory.userId);
    return owner ? name + ' · ' + owner.username : name;
  }

  responsibleName(id: number | null | undefined): string {
    if (!id) return '—';
    const user = this.userOptions.find(x => x.id === id);
    return user ? this.userLabel(user) : 'Usuario no disponible';
  }

  loadFilterOptions(): void {
    this.optionsError = '';
    this.historyApi.getInventories<HistoryInventory>().subscribe({
      next: rows => {
        this.inventoryOptions = (Array.isArray(rows) ? rows : [])
          .filter(x => !x.isMaster)
          .sort((a, b) => this.inventoryLabel(a).localeCompare(this.inventoryLabel(b), 'es'));
        this.rebuildSelectOptions();
        this.cdr.markForCheck();
      },
      error: () => {
        this.optionsError = 'No se pudieron cargar los inventarios para el filtro por nombre.';
        this.toast.error(this.optionsError, 'Filtros del historial');
        this.cdr.markForCheck();
      }
    });
    this.historyApi.getUsers<HistoryUser>().subscribe({
      next: rows => {
        this.userOptions = (Array.isArray(rows) ? rows : [])
          .sort((a, b) => this.userLabel(a).localeCompare(this.userLabel(b), 'es'));
        this.rebuildSelectOptions();
        this.cdr.markForCheck();
      },
      error: () => {
        this.optionsError = 'No se pudieron cargar los usuarios para el filtro por nombre.';
        this.toast.error(this.optionsError, 'Filtros del historial');
        this.cdr.markForCheck();
      }
    });
  }

  applyFilters(): void {
    this.page = 1;
    this.load();
  }

  next(): void {
    if (this.page * this.pageSize < this.total) {
      this.page++;
      this.load();
    }
  }

  changePage(page: number): void { if (this.loading || page < 1 || page === this.page) return; this.page = page; this.load(); }
  changePageSize(size: number): void { if (![10, 20, 50, 100].includes(size) || size === this.pageSize) return; this.pageSize = size; this.page = 1; this.load(); }
  previous(): void {
    if (this.page > 1) {
      this.page--;
      this.load();
    }
  }

  load(): void {
    if (this.loading) return;
    let params = new HttpParams().set('page', this.page).set('pageSize', this.pageSize);
    for (const [key, value] of [
      ['inventoryId', this.inventoryId],
      ['userId', this.userId],
      ['actorUserId', this.actorUserId],
      ['actionId', this.actionId]
    ] as const) {
      if (value.trim() !== '') params = params.set(key, value.trim());
    }
    if (this.from) params = params.set('from', new Date(`${this.from}T00:00:00`).toISOString());
    if (this.to) params = params.set('to', new Date(`${this.to}T23:59:59`).toISOString());
    this.loading = true;
    this.error = '';
    this.cdr.markForCheck();
    this.historyApi.getHistory<MasterHistoryResponse>('/Movements/master/history', params).subscribe({
      next: result => {
        this.items = result.items ?? [];
        this.total = result.total ?? 0;
        this.loading = false;
        this.hasLoaded = true;
        this.cdr.markForCheck();
      },
      error: err => {
        this.loading = false;
        this.hasLoaded = true;
        this.error = String(err?.error?.error || 'No se pudo consultar el historial de la empresa.');
        this.toast.error(this.error, 'Historial administrativo');
        this.cdr.markForCheck();
      }
    });
  }
}