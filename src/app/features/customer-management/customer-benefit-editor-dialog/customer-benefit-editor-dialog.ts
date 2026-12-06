import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InvInfoTooltipDirective } from '../../../shared/ui/directives/inv-info-tooltip.directive';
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
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { InventoryDialogMotionDirective } from '../../../shared/ui/directives/inv-dialog-motion.directive';
import { UiTableEmptyRowComponent } from '../../../shared/ui/components/ui-table-empty-row.component';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

type BenefitConditionKind =
  | 'minimumPurchaseAmount'
  | 'minimumQuantity'
  | 'customerTypes'
  | 'paymentMethods'
  | 'articleIds'
  | 'categoryIds'
  | 'brandIds';

interface AppliedBenefitCondition {
  kind: BenefitConditionKind;
  label: string;
  summary: string;
}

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
    MatTooltipModule, InvInfoTooltipDirective,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    ModalShellComponent,
    InventoryDialogMotionDirective,
    UiControlDirective,
    UiSelectComponent,
    UiButtonDirective,
    UiTableEmptyRowComponent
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
  private lastEmptyCatalogToastKey = '';
  readonly benefit = this.data.benefit;

  saving = false;
  loadingCatalogs = false;
  catalogError = '';
  articles: Article[] = [];
  categories: Category[] = [];
  brands: Brand[] = [];
  activeSection = 0;
  validityVisited = false;
  selectedConditionType: BenefitConditionKind | null = null;
  selectedConditionValue: UiSelectValue = null;
  selectedConditionNumber = '';

  readonly conditionTypeOptions: UiSelectOption[] = [
    { value: 'minimumPurchaseAmount', label: 'Compra mínima' },
    { value: 'minimumQuantity', label: 'Cantidad mínima' },
    { value: 'customerTypes', label: 'Tipo de cliente' },
    { value: 'paymentMethods', label: 'Medio de pago' },
    { value: 'articleIds', label: 'Artículos' },
    { value: 'categoryIds', label: 'Categorías' },
    { value: 'brandIds', label: 'Marcas' }
  ];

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
        this.notifyIfCatalogEmpty();
      },
      error: () => {
        this.loadingCatalogs = false;
        this.catalogError = 'No se pudieron cargar los catálogos de condiciones.';
        this.toast.error(this.catalogError, 'Condiciones del beneficio');
        this.cdr.markForCheck();
      }
    });
  }

  get availableConditionOptions(): UiSelectOption[] {
    return this.conditionTypeOptions.filter(option => {
      const kind = option.value as BenefitConditionKind;
      const allowsMultipleValues = !['minimumPurchaseAmount', 'minimumQuantity'].includes(kind);
      return allowsMultipleValues || !this.isConditionApplied(kind);
    });
  }

  get isNumericCondition(): boolean {
    return this.selectedConditionType === 'minimumPurchaseAmount' ||
      this.selectedConditionType === 'minimumQuantity';
  }

  get isCatalogCondition(): boolean {
    return this.selectedConditionType === 'articleIds' ||
      this.selectedConditionType === 'categoryIds' ||
      this.selectedConditionType === 'brandIds';
  }

  get conditionValueLabel(): string {
    switch (this.selectedConditionType) {
      case 'minimumPurchaseAmount': return 'Importe mínimo (S/)';
      case 'minimumQuantity': return 'Cantidad mínima';
      case 'customerTypes': return 'Tipos de cliente permitidos';
      case 'paymentMethods': return 'Medios de pago permitidos';
      case 'articleIds': return 'Artículos permitidos';
      case 'categoryIds': return 'Categorías permitidas';
      case 'brandIds': return 'Marcas permitidas';
      default: return 'Valor';
    }
  }

  get conditionValueOptions(): UiSelectOption[] {
    switch (this.selectedConditionType) {
      case 'customerTypes':
        return this.customerTypes.map(item => ({ value: item.value, label: item.label }));
      case 'paymentMethods':
        return this.paymentMethods.map(item => ({ value: item.value, label: item.label }));
      case 'articleIds':
        return this.articles.map(item => ({
          value: item.id,
          label: item.code ? item.name + ' · ' + item.code : item.name
        }));
      case 'categoryIds':
        return this.categories.map(item => ({ value: item.id, label: item.name }));
      case 'brandIds':
        return this.brands.map(item => ({ value: item.id, label: item.name }));
      default:
        return [];
    }
  }

  get canAddCondition(): boolean {
    if (!this.selectedConditionType) return false;
    if (this.isNumericCondition) {
      const value = Number(this.selectedConditionNumber);
      return this.selectedConditionNumber.trim() !== '' && Number.isFinite(value) && value > 0;
    }
    return this.selectedConditionValue !== null &&
      this.selectedConditionValue !== '' &&
      this.selectedConditionValue !== undefined;
  }

  private isConditionApplied(kind: BenefitConditionKind): boolean {
    switch (kind) {
      case 'minimumPurchaseAmount': return !!this.ruleMinimumPurchase.trim();
      case 'minimumQuantity': return !!this.ruleMinimumQuantity.trim();
      case 'customerTypes': return this.ruleCustomerTypes.length > 0;
      case 'paymentMethods': return this.rulePaymentMethods.length > 0;
      case 'articleIds': return this.ruleArticleIds.length > 0;
      case 'categoryIds': return this.ruleCategoryIds.length > 0;
      case 'brandIds': return this.ruleBrandIds.length > 0;
      default: return false;
    }
  }

  private notifyIfCatalogEmpty(): void {
    if (!this.isCatalogCondition || this.loadingCatalogs) {
      this.lastEmptyCatalogToastKey = '';
      return;
    }
    if (!this.conditionValueOptions.length) {
      const key = `${this.selectedConditionType}`;
      if (this.lastEmptyCatalogToastKey !== key) {
        this.lastEmptyCatalogToastKey = key;
        this.toast.warning('No hay opciones disponibles para este criterio.');
      }
    } else {
      this.lastEmptyCatalogToastKey = '';
    }
  }

  onConditionTypeChange(value: UiSelectValue): void {
    this.selectedConditionType = typeof value === 'string'
      ? value as BenefitConditionKind
      : null;
    this.selectedConditionValue = null;
    this.selectedConditionNumber = '';
    this.lastEmptyCatalogToastKey = '';
    this.notifyIfCatalogEmpty();
  }

  onConditionNumberChange(value: string | number | null): void {
    this.selectedConditionNumber = value == null ? '' : String(value);
    this.cdr.markForCheck();
  }

  onConditionValueChange(value: UiSelectValue): void {
    this.selectedConditionValue = Array.isArray(value) ? value[0] ?? null : value;
    this.cdr.markForCheck();
  }

  editCondition(kind: BenefitConditionKind): void {
    this.selectedConditionType = kind;
    this.selectedConditionNumber = '';
    this.selectedConditionNumber = '';
    this.selectedConditionValue = null;

    switch (kind) {
      case 'minimumPurchaseAmount':
        this.selectedConditionNumber = this.ruleMinimumPurchase;
        break;
      case 'minimumQuantity':
        this.selectedConditionNumber = this.ruleMinimumQuantity;
        break;
      case 'customerTypes':
        this.selectedConditionValue = this.ruleCustomerTypes[0] ?? null;
        break;
      case 'paymentMethods':
        this.selectedConditionValue = this.rulePaymentMethods[0] ?? null;
        break;
      case 'articleIds':
        this.selectedConditionValue = this.ruleArticleIds[0] ?? null;
        break;
      case 'categoryIds':
        this.selectedConditionValue = this.ruleCategoryIds[0] ?? null;
        break;
      case 'brandIds':
        this.selectedConditionValue = this.ruleBrandIds[0] ?? null;
        break;
    }

    this.notifyIfCatalogEmpty();
    this.cdr.markForCheck();
  }

  addCondition(): void {
    if (!this.canAddCondition || !this.selectedConditionType) return;
    const value = this.selectedConditionValue;

    switch (this.selectedConditionType) {
      case 'minimumPurchaseAmount':
        this.ruleMinimumPurchase = String(Number(this.selectedConditionNumber));
        break;
      case 'minimumQuantity':
        this.ruleMinimumQuantity = String(Number(this.selectedConditionNumber));
        break;
      case 'customerTypes':
        if (typeof value === 'string') this.ruleCustomerTypes = [...new Set([...this.ruleCustomerTypes, value])];
        break;
      case 'paymentMethods':
        if (typeof value === 'string') this.rulePaymentMethods = [...new Set([...this.rulePaymentMethods, value])];
        break;
      case 'articleIds': {
        const id = Number(value);
        if (Number.isInteger(id) && id > 0) this.ruleArticleIds = [...new Set([...this.ruleArticleIds, id])];
        break;
      }
      case 'categoryIds': {
        const id = Number(value);
        if (Number.isInteger(id) && id > 0) this.ruleCategoryIds = [...new Set([...this.ruleCategoryIds, id])];
        break;
      }
      case 'brandIds': {
        const id = Number(value);
        if (Number.isInteger(id) && id > 0) this.ruleBrandIds = [...new Set([...this.ruleBrandIds, id])];
        break;
      }
    }

    this.selectedConditionType = null;
    this.selectedConditionValue = null;
    this.selectedConditionNumber = '';
    this.cdr.markForCheck();
  }

  removeCondition(kind: BenefitConditionKind): void {
    switch (kind) {
      case 'minimumPurchaseAmount': this.ruleMinimumPurchase = ''; break;
      case 'minimumQuantity': this.ruleMinimumQuantity = ''; break;
      case 'customerTypes': this.ruleCustomerTypes = []; break;
      case 'paymentMethods': this.rulePaymentMethods = []; break;
      case 'articleIds': this.ruleArticleIds = []; break;
      case 'categoryIds': this.ruleCategoryIds = []; break;
      case 'brandIds': this.ruleBrandIds = []; break;
    }
    this.cdr.markForCheck();
  }

  get appliedConditions(): AppliedBenefitCondition[] {
    const applied: AppliedBenefitCondition[] = [];
    if (this.ruleMinimumPurchase.trim()) {
      applied.push({
        kind: 'minimumPurchaseAmount',
        label: 'Compra mínima',
        summary: 'S/ ' + Number(this.ruleMinimumPurchase).toFixed(2)
      });
    }
    if (this.ruleMinimumQuantity.trim()) {
      applied.push({
        kind: 'minimumQuantity',
        label: 'Cantidad mínima',
        summary: String(this.ruleMinimumQuantity)
      });
    }
    if (this.ruleCustomerTypes.length) {
      const labels = this.ruleCustomerTypes.map(value =>
        this.customerTypes.find(item => item.value === value)?.label || value);
      applied.push({ kind: 'customerTypes', label: 'Tipo de cliente', summary: labels.join(', ') });
    }
    if (this.rulePaymentMethods.length) {
      const labels = this.rulePaymentMethods.map(value =>
        this.paymentMethods.find(item => item.value === value)?.label || value);
      applied.push({ kind: 'paymentMethods', label: 'Medio de pago', summary: labels.join(', ') });
    }
    if (this.ruleArticleIds.length) {
      const labels = this.ruleArticleIds.map(id =>
        this.articles.find(item => item.id === id)?.name || 'Artículo #' + id);
      applied.push({ kind: 'articleIds', label: 'Artículos', summary: labels.join(', ') });
    }
    if (this.ruleCategoryIds.length) {
      const labels = this.ruleCategoryIds.map(id =>
        this.categories.find(item => item.id === id)?.name || 'Categoría #' + id);
      applied.push({ kind: 'categoryIds', label: 'Categorías', summary: labels.join(', ') });
    }
    if (this.ruleBrandIds.length) {
      const labels = this.ruleBrandIds.map(id =>
        this.brands.find(item => item.id === id)?.name || 'Marca #' + id);
      applied.push({ kind: 'brandIds', label: 'Marcas', summary: labels.join(', ') });
    }
    return applied;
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

  get commercialReady(): boolean {
    const value = this.editing.value.trim() === '' ? null : Number(this.editing.value);
    if (!this.editing.name.trim() || this.editing.name.trim().length > 150) return false;
    if (this.isMonetary && (value === null || !Number.isFinite(value))) return false;
    if (this.isPercentage && (value! <= 0 || value! > 100)) return false;
    if (this.editing.benefitType === 'fixed_discount' && value! <= 0) return false;
    if (this.isMonetary && value !== null && Math.round(value * 100) !== value * 100) return false;
    if (this.editing.benefitType === 'preferential_price' && value! < 0) return false;
    return true;
  }

  get hasValidityConfig(): boolean {
    return !!(this.formatIsoDate(this.editing.validFrom) || this.formatIsoDate(this.editing.validUntil));
  }

  get validityReady(): boolean {
    const validFrom = this.formatIsoDate(this.editing.validFrom);
    const validUntil = this.formatIsoDate(this.editing.validUntil);
    if (validFrom && validUntil && validUntil < validFrom) return false;
    return this.hasValidityConfig;
  }

  get sections(): ModalSection[] {
    return [
      { id: 'commercial', label: 'Comercio', completed: this.commercialReady, disabled: this.saving },
      { id: 'conditions', label: 'Condiciones', completed: this.hasRules, disabled: this.saving },
      { id: 'validity', label: 'Vigencia y estado', completed: this.validityReady, disabled: this.saving }
    ];
  }

  onSectionChange(index: number): void {
    if (!this.saving && index >= 0 && index <= 2) {
      this.activeSection = index;
      if (index === 2) {
        this.validityVisited = true;
      }
      this.cdr.markForCheck();
    }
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