import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Article } from '../../../core/models/article.model';
import { Brand } from '../../../core/models/brand.model';
import { Category } from '../../../core/models/category.model';
import { CUSTOMER_TYPE_OPTIONS } from '../../../core/models/customer.model';
import { CustomerBenefit, CustomerBenefitRules, CustomerBenefitType, CustomerBenefitWrite } from '../../../core/models/customer-benefit.model';
import { ArticleService } from '../../../core/services/articles';
import { BrandService } from '../../../core/services/brands';
import { CategoryService } from '../../../core/services/category';
import { CustomerService } from '../../../core/services/customers';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import { UiSelectComponent, UiSelectOption, UiSelectValue } from '../../../shared/ui/components/ui-select/ui-select.component';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

export interface CustomerBenefitEditorDialogData {
  customerId: number;
  benefit?: CustomerBenefit;
}

@Component({
  selector: 'app-customer-benefit-editor-dialog',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    ModalShellComponent,
    UiControlDirective,
    UiSelectComponent
  ],
  providers: [
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'es-PE' }
  ],
  templateUrl: './customer-benefit-editor-dialog.html',
  styleUrl: './customer-benefit-editor-dialog.scss'
})
export class CustomerBenefitEditorDialogComponent implements OnInit {
  readonly data = inject<CustomerBenefitEditorDialogData>(MAT_DIALOG_DATA);
  private readonly dialog = inject(MatDialogRef<CustomerBenefitEditorDialogComponent, boolean>);
  private readonly api = inject(CustomerService);
  private readonly articlesApi = inject(ArticleService);
  private readonly categoriesApi = inject(CategoryService);
  private readonly brandsApi = inject(BrandService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly benefit = this.data.benefit;
  saving = false;
  loadingCatalogs = false;
  catalogError = '';
  articles: Article[] = [];
  categories: Category[] = [];
  brands: Brand[] = [];
  articleSearch = '';
  categorySearch = '';
  brandSearch = '';

  readonly customerTypes = CUSTOMER_TYPE_OPTIONS;
  readonly paymentMethods = [
    { value: 'Efectivo', label: 'Efectivo' },
    { value: 'Tarjeta', label: 'Tarjeta' },
    { value: 'Transferencia', label: 'Transferencia' },
    { value: 'Yape', label: 'Yape' },
    { value: 'Plin', label: 'Plin' },
    { value: 'Bim', label: 'Bim' },
    { value: 'Cuotas', label: 'Venta a cuotas' }
  ];

  readonly types: Array<{ value: CustomerBenefitType; label: string; description: string }> = [
    { value: 'percentage_discount', label: 'Descuento porcentual', description: 'Reduce un porcentaje del subtotal.' },
    { value: 'fixed_discount', label: 'Descuento fijo', description: 'Resta un importe fijo al subtotal.' },
    { value: 'preferential_price', label: 'Precio preferencial', description: 'Establece un precio unitario especial.' },
    { value: 'credit_terms', label: 'Condiciones de crédito', description: 'Condición informativa para ventas a crédito.' },
    { value: 'free_item', label: 'Producto de cortesía', description: 'Beneficio informativo que puede entregarse al cliente.' },
    { value: 'priority', label: 'Atención prioritaria', description: 'Preferencia de atención.' },
    { value: 'delivery', label: 'Entrega especial', description: 'Condiciones de entrega.' },
    { value: 'points', label: 'Puntos / recompensas', description: 'Acuerdo de puntos o recompensas.' },
    { value: 'other', label: 'Otro beneficio', description: 'Otra consideración comercial.' }
  ];

  readonly typeOptions: UiSelectOption[] = this.types.map(type => ({
    value: type.value,
    label: type.label
  }));

  readonly statusOptions: UiSelectOption[] = [
    { value: 'active', label: 'Activo' },
    { value: 'inactive', label: 'Inactivo' }
  ];

  ruleMinimumPurchase = this.benefit?.rules?.minimumPurchaseAmount == null
    ? '' : String(this.benefit.rules.minimumPurchaseAmount);
  ruleMinimumQuantity = this.benefit?.rules?.minimumQuantity == null
    ? '' : String(this.benefit.rules.minimumQuantity);
  ruleCustomerTypes = [...(this.benefit?.rules?.customerTypes || [])];
  ruleArticleIds = [...(this.benefit?.rules?.articleIds || [])];
  ruleCategoryIds = [...(this.benefit?.rules?.categoryIds || [])];
  ruleBrandIds = [...(this.benefit?.rules?.brandIds || [])];
  rulePaymentMethods = [...(this.benefit?.rules?.paymentMethods || [])];

  editing = {
    name: this.benefit?.name || '',
    benefitType: (this.benefit?.benefitType || 'other') as CustomerBenefitType,
    description: this.benefit?.description || '',
    value: this.benefit?.value == null ? '' : String(this.benefit.value),
    conditions: this.benefit?.conditions || '',
    validFrom: this.parseIsoDate(this.benefit?.validFrom),
    validUntil: this.parseIsoDate(this.benefit?.validUntil),
    isActive: this.benefit?.isActive ?? true
  };

  ngOnInit(): void { this.loadCatalogs(); }

  loadCatalogs(): void {
    this.loadingCatalogs = true;
    this.catalogError = '';
    forkJoin({
      articles: this.articlesApi.getArticles().pipe(catchError(() => of([] as Article[]))),
      categories: this.categoriesApi.getCategories(true).pipe(catchError(() => of([] as Category[]))),
      brands: this.brandsApi.getBrands(true).pipe(catchError(() => of([] as Brand[])))
    }).subscribe({
      next: result => {
        this.articles = (result.articles || []).filter(item => item.isActive)
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        this.categories = (result.categories || []).filter(item => item.isActive)
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        this.brands = (result.brands || []).filter(item => item.isActive)
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        this.loadingCatalogs = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingCatalogs = false;
        this.catalogError = 'No se pudieron cargar los catálogos de condiciones.';
        this.cdr.markForCheck();
      }
    });
  }

  get filteredArticles(): Article[] {
    const q = this.articleSearch.trim().toLocaleLowerCase('es');
    return this.articles.filter(item => !q ||
      [item.name, item.code, item.model].some(value => String(value || '').toLocaleLowerCase('es').includes(q)));
  }

  get filteredCategories(): Category[] {
    const q = this.categorySearch.trim().toLocaleLowerCase('es');
    return this.categories.filter(item => !q || item.name.toLocaleLowerCase('es').includes(q));
  }

  get filteredBrands(): Brand[] {
    const q = this.brandSearch.trim().toLocaleLowerCase('es');
    return this.brands.filter(item => !q || item.name.toLocaleLowerCase('es').includes(q));
  }

  readonly benefitTypeOptions = this.typeOptions;

  get statusValue(): string { return this.editing.isActive ? 'active' : 'inactive'; }

  onBenefitTypeChange(value: UiSelectValue): void {
    if (typeof value === 'string') this.editing.benefitType = value as CustomerBenefitType;
  }

  onStatusChange(value: UiSelectValue): void { this.editing.isActive = value === 'active'; }

  get isMonetary(): boolean {
    return ['percentage_discount', 'fixed_discount', 'preferential_price'].includes(this.editing.benefitType);
  }

  get isPercentage(): boolean { return this.editing.benefitType === 'percentage_discount'; }

  get selectedTypeDescription(): string {
    return this.types.find(type => type.value === this.editing.benefitType)?.description || '';
  }

  get hasRules(): boolean {
    return !!this.ruleMinimumPurchase.trim() || !!this.ruleMinimumQuantity.trim() ||
      this.ruleCustomerTypes.length > 0 || this.ruleArticleIds.length > 0 ||
      this.ruleCategoryIds.length > 0 || this.ruleBrandIds.length > 0 ||
      this.rulePaymentMethods.length > 0;
  }

  get valid(): boolean {
    const value = this.editing.value.trim() === '' ? null : Number(this.editing.value);
    const minimumPurchase = this.ruleMinimumPurchase.trim() === '' ? null : Number(this.ruleMinimumPurchase);
    const minimumQuantity = this.ruleMinimumQuantity.trim() === '' ? null : Number(this.ruleMinimumQuantity);
    const validFrom = this.formatIsoDate(this.editing.validFrom);
    const validUntil = this.formatIsoDate(this.editing.validUntil);
    if (!this.editing.name.trim() || this.editing.name.trim().length > 150) return false;
    if (validFrom && validUntil && validUntil < validFrom) return false;
    if (this.isMonetary && (value === null || !Number.isFinite(value))) return false;
    if (this.isPercentage && (value! <= 0 || value! > 100)) return false;
    if (this.editing.benefitType === 'fixed_discount' && value! <= 0) return false;
    if (this.isMonetary && value !== null && Math.round(value * 100) !== value * 100) return false;
    if (this.editing.benefitType === 'preferential_price' && value! < 0) return false;
    if (minimumPurchase !== null && (!Number.isFinite(minimumPurchase) || minimumPurchase <= 0)) return false;
    if (minimumQuantity !== null && (!Number.isFinite(minimumQuantity) || minimumQuantity <= 0)) return false;
    return true;
  }

  get sections(): ModalSection[] {
    return [{ id: 'benefit', label: 'Beneficio', completed: this.valid, disabled: this.saving } ];
  }

  get actions(): ModalFooterAction[] {
    return [
      { id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 0, disabled: this.saving },
      {
        id: 'primary',
        label: this.benefit ? 'Guardar cambios' : 'Crear beneficio',
        tone: 'primary',
        icon: 'save',
        order: 1,
        disabled: !this.valid || this.saving
      }
    ];
  }

  isSelected(values: number[], id: number): boolean { return values.includes(id); }
  toggleNumber(values: number[], id: number, checked: boolean): void {
    if (checked && !values.includes(id)) values.push(id);
    if (!checked) {
      const index = values.indexOf(id);
      if (index >= 0) values.splice(index, 1);
    }
  }

  isTextSelected(values: string[], value: string): boolean {
    return values.some(item => item.toLowerCase() === value.toLowerCase());
  }

  toggleText(values: string[], value: string, checked: boolean): void {
    if (checked && !this.isTextSelected(values, value)) values.push(value);
    if (!checked) {
      const index = values.findIndex(item => item.toLowerCase() === value.toLowerCase());
      if (index >= 0) values.splice(index, 1);
    }
  }

  handleAction(action: ModalActionId): void {
    if (action === 'cancel' || action === 'close') this.close();
    if (action === 'primary') this.save();
  }

  close(): void { if (!this.saving) this.dialog.close(false); }

  save(): void {
    if (!this.valid || this.saving) return;
    this.saving = true;
    const rules: CustomerBenefitRules = {
      minimumPurchaseAmount: this.ruleMinimumPurchase.trim() ? Number(this.ruleMinimumPurchase) : null,
      minimumQuantity: this.ruleMinimumQuantity.trim() ? Number(this.ruleMinimumQuantity) : null,
      customerTypes: [...this.ruleCustomerTypes],
      articleIds: [...this.ruleArticleIds],
      categoryIds: [...this.ruleCategoryIds],
      brandIds: [...this.ruleBrandIds],
      paymentMethods: [...this.rulePaymentMethods]
    };
    const input: CustomerBenefitWrite = {
      name: this.editing.name.trim(),
      benefitType: this.editing.benefitType,
      description: this.editing.description.trim() || null,
      value: this.isMonetary ? Number(this.editing.value) : null,
      conditions: this.editing.conditions.trim() || null,
      rules: this.hasRules ? rules : null,
      validFrom: this.formatIsoDate(this.editing.validFrom),
      validUntil: this.formatIsoDate(this.editing.validUntil),
      isActive: this.editing.isActive
    };
    const onSuccess = () => {
      this.saving = false;
      this.dialog.close(true);
    };
    const onError = (error: unknown) => {
      this.saving = false;
      const response = error as { error?: { error?: string } } | null;
      this.toast.error(String(response?.error?.error || 'No se pudo guardar el beneficio.'));
      this.cdr.markForCheck();
    };

    if (this.benefit) {
      this.api.updateBenefit(this.data.customerId, this.benefit.id, input).subscribe({ next: onSuccess, error: onError });
    } else {
      this.api.createBenefit(this.data.customerId, input).subscribe({ next: onSuccess, error: onError });
    }
  }

  private parseIsoDate(value?: string | null): Date | null {
    if (!value) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private formatIsoDate(value: Date | null): string | null {
    if (!value || Number.isNaN(value.getTime())) return null;
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
