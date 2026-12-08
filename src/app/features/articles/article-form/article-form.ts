import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiSelectComponent } from '../../../shared/ui/components/ui-select/ui-select.component';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { InventoryDialogMotionDirective } from '../../../shared/ui/directives/inv-dialog-motion.directive';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormArray } from '@angular/forms';
import { MatDialog, MatDialogRef, MatDialogModule, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import type { Observable } from 'rxjs';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { ToastService } from '../../../shared/toast/toast.service';
import { BarcodeFormat, BrowserMultiFormatReader } from '@zxing/browser';

import { CategoryService } from '../../../core/services/category';
import { BrandService } from '../../../core/services/brands';
import { Brand } from '../../../core/models/brand.model';
import { ArticleService } from '../../../core/services/articles';
import { InventoryContextService } from '../../../core/services/inventory-context';
import { Article, ArticleDetail } from '../../../core/models/article.model';
import { BrandDialogComponent, BrandDialogData } from '../brand-dialog/brand-dialog';
import { isMeasuredUnit, isPackUnit, isUnitName, isUnitConversion, fixedUnitFactor, validPieces, validQuantity, quantityStep, quantityLabel } from '../../../shared/inventory/inventory-units';
import {MeasurementUnitsService, MeasurementUnit} from '../../../core/services/measurement-units';
import { AccessService } from '../../../core/services/access';
import { ArticleSupplierDialogComponent } from '../article-supplier-dialog/article-supplier-dialog';
import {
  ArticleReferenceDataService, ArticleSupplierReference, ArticleParameterReference,
  CurrencyReference, ExchangeRateReference
} from '../../../core/services/article-reference-data';
import { DecodeHintType } from '@zxing/library';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { InvInfoTooltipDirective } from '../../../shared/ui/directives/inv-info-tooltip.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

interface AttributeField {
  control: string;
  label: string;
}

@Component({
  selector: 'app-article-form',
  standalone: true,
  imports: [
    UiButtonDirective, UiSelectComponent, UiControlDirective, CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatSelectModule, MatTooltipModule, InvInfoTooltipDirective,
    InventoryDialogMotionDirective, ModalShellComponent
  ],
  templateUrl: './article-form.html',
  styleUrls: ['./article-form.scss']
})

export class ArticleFormComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);
  private categoryService = inject(CategoryService);
  private brandService = inject(BrandService);
  private articleService = inject(ArticleService);
  private inventoryContext = inject(InventoryContextService);
  private dialog = inject(MatDialog);
  private readonly modalStandards = inject(ModalStandardService);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly measurementUnitsService = inject(MeasurementUnitsService);
  private readonly referenceData = inject(ArticleReferenceDataService);
  private readonly access = inject(AccessService);
  private todasLasUnidades: MeasurementUnit[] = [];
  public dialogRef = inject(MatDialogRef<ArticleFormComponent>);
  public data = inject(MAT_DIALOG_DATA, { optional: true });

  identityForm!: FormGroup;
  logisticsForm!: FormGroup;
  financeForm!: FormGroup;

  categoriasHijas: any[] = [];
  marcasGlobales: Brand[] = [];
  marcasFiltradas: Brand[] = [];
  isLoadingCategories = false;
  isLoadingBrands = false;
  isScanningLive = false;
  isCameraActive = false;
  isContinuousScanMode = false;
  isClosingMultiScanner = false;
  private currentScanTarget: string = '';
  private scanControls: any = null;
  categoriesError = '';
  brandsError = '';
  unidades: string[] = [];
  private previousPurchaseUnit = '';
  unitLoadError = '';
  activeTargetEntryLabel = '';

  proveedores: ArticleSupplierReference[] = [];
  estados: ArticleParameterReference[] = [];
  condiciones: ArticleParameterReference[] = [];
  ubicaciones: ArticleParameterReference[] = [];
  exchangeRatesInfo: { date: string, usd: number, eur: number } | null = null;
  supplierError = '';
  canManageSuppliers = false;
  masterInventoryId = 0;
  activeTargetEntryIdx = -1;
  parameterError = '';
  currencyError = '';
  isLoadingReferences = false;
  monedas: { id: number; code: string; label: string; rate: number | null; rateDate: string | null }[] = [
    { id: 0, code: 'S/.', label: 'Soles (PEN)', rate: 1, rateDate: null }
  ];
  exchangeRateNotice = '';
  currencyRateWarning = '';
  currentTrackingMode = '';

  utilityPerUnit = 0;
  marginPercent = 0; // Ganancia sobre costo, según cálculo original.
  profitabilityRatio = 0;
  isLoss = false;
  hasFinancialEstimate = false;

  // Archivos seleccionados: se conservan al alternar las pestañas.
  mainPhotoPreview: string | null = null;
  mainPhotoFile: File | null = null;
  voucherPreview: string | null = null;
  voucherFile: File | null = null;
  voucherActionsOpen = false;
  isVoucherPdf = false;
  isEditLoading = Boolean(this.data?.id);

  @ViewChild('mediaViewer') mediaViewer?: ElementRef<HTMLDialogElement>;
  mediaPreviewKind: 'photo' | 'voucher' | null = null;
  mediaPreviewPdfUrl: SafeResourceUrl | null = null;
  mediaPreviewZoom = 1;
  mediaPanX = 0;
  mediaPanY = 0;
  isMediaDragging = false;
  photoActionsOpen = false;
  private mediaPointerId: number | null = null;
  private mediaDragOriginX = 0;
  private mediaDragOriginY = 0;
  private mediaDragStartX = 0;
  private mediaDragStartY = 0;

  get mediaZoomPercent(): number { return Math.round(this.mediaPreviewZoom * 100); }

  get mediaPreviewTitle(): string {
    if (this.mediaPreviewKind === 'photo') return this.mainPhotoFile?.name || 'Foto principal';
    if (this.mediaPreviewKind === 'voucher') return this.voucherFile?.name || 'Comprobante';
    return 'Vista ampliada';
  }

  @ViewChild('multiScannerModal') multiScannerModal!: ElementRef<HTMLDialogElement>;
  isMultiScanning = false;
  pendingSerialsCount = 0;
  currentScanIndex = 0;
  totalExpectedSerials = 0;
  private multiScanControls: any = null;

  @ViewChild('cameraVideo') cameraVideo?: ElementRef<HTMLVideoElement>;
  isCameraOpen = false;
  isOpeningCamera = false;
  isCapturingPhoto = false;
  private cameraStream: MediaStream | null = null;
  private cameraRequestId = 0;
  private photoObjectUrl: string | null = null;
  private voucherObjectUrl: string | null = null;

  codeReader = new BrowserMultiFormatReader();
  isScanning = false;
  isEditMode = false;
  isSaving = false;
  private existingArticle: Article | null = null;
  /* FASE 4.1 */
  extraSerialNumbers: string[] = [];
  draftExtraSerialNumbers: string[] = [];

  get additionalSerialIndexes(): number[] {
    if (this.currentTrackingMode !== 'Serializado' || this.isEditMode) return [];
    const count = Number(this.logisticsForm?.get('stock')?.value);
    if (!Number.isInteger(count) || count < 1 || count > 1000) return [];
    return Array.from({length: count - 1}, (_, i) => i);
  }
  trackBySerialIndex(index: number): number { return index; }
  setExtraSerial(index: number, event: Event): void {
    this.extraSerialNumbers[index] = (event.target as HTMLInputElement).value;
  }
  get hasSeveralExistingSerials(): boolean {
    return (this.existingArticle?.details ?? this.existingArticle?.articleDetails ?? []).length > 1;
  }
  private editHydrated = false;
  private removedPhoto = false;
  private removedVoucher = false;

  currentStep = 1;
  activeSubTab: 'general' | 'attributes' | 'images' = 'general';

  readonly articleSelectPanelClass = ['inventory-select-options', 'inv-standard-select-panel'];

  get modalSections(): ModalSection[] {
    return [
      { id: 'identity', label: 'Identidad', completed: this.currentStep > 1 },
      { id: 'logistics', label: 'Logística', completed: this.currentStep > 2, disabled: !this.isIdentityComplete },
      {
        id: 'finance',
        label: 'Finanzas',
        disabled: !this.isIdentityComplete || Boolean(this.logisticsForm?.invalid)
      }
    ];
  }

  get modalFooterActions(): ModalFooterAction[] {
    const actions: ModalFooterAction[] = [];
    if (this.currentStep > 1) {
      actions.push({ id: 'previous', label: 'Anterior', tone: 'secondary', icon: 'arrow_back', order: 0 });
    }
    actions.push({ id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 1 });
    if (this.currentStep === 1) {
      actions.push({ id: 'next', label: 'Siguiente: Logística', tone: 'primary', icon: 'arrow_forward', order: 2 });
    } else if (this.currentStep === 2) {
      actions.push({ id: 'next', label: 'Siguiente: Finanzas', tone: 'primary', icon: 'arrow_forward', order: 2 });
    } else {
      actions.push({
        id: 'primary',
        label: this.isEditMode ? 'Actualizar artículo' : 'Guardar artículo',
        tone: 'primary',
        icon: 'save',
        order: 2,
        disabled: this.isSaving
      });
    }
    return actions;
  }

  handleModalAction(action: ModalActionId): void {
    switch (action) {
      case 'previous':
        this.setStep(this.currentStep - 1);
        break;
      case 'cancel':
      case 'close':
        this.dialogRef.close();
        break;
      case 'next':
        if (this.currentStep === 1) this.goNextFromIdentity();
        else if (this.currentStep === 2) this.goNextFromLogistics();
        break;
      case 'primary':
        this.onSubmit();
        break;
    }
  }
  attemptedNext = false;
  attemptedLogistics = false;
  attemptedSave = false;
  // El mensaje vuelve a informativo al reingresar al campo; reaparece solo tras validar.
  private readonly clearedMessages = new Set<string>();
  initialQuantityLabel = 'Cantidad inicial de compra';
  pricesIncludeIgv = true;
  readonly igvRate = 0.18; // Estimación IGV + IPM vigente en Perú (2026).
  igvSalePerUnit = 0;
  igvCostPerUnit = 0;
  igvDifferencePerUnit = 0;
  netSalePerUnit = 0;
  netCostPerUnit = 0;
  // MODAL_SERIES_FINANZAS_2026: paquetes serializados en alta, no modificación de existencias en edición.
  
  get requiresUnitConversion(): boolean {
    return isUnitConversion(
      String(this.logisticsForm?.get('acqUnit')?.value ?? ''),
      String(this.logisticsForm?.get('saleUnit')?.value ?? '')
    );
  }
  get isPhysicalPurchase(): boolean {
    return isMeasuredUnit(String(this.logisticsForm?.get('acqUnit')?.value ?? ''));
  }
  get fixedFactor(): number | null {
    if (!this.requiresUnitConversion) return null;
    return fixedUnitFactor(String(this.logisticsForm?.get('acqUnit')?.value ?? ''));
  }
  get purchaseStep(): number {
    return quantityStep(String(this.logisticsForm?.get('acqUnit')?.value ?? ''));
  }
  get stockStep(): number {
    return quantityStep(String(this.logisticsForm?.get('saleUnit')?.value ?? ''));
  }
  get saleUnits(): string[] {
    const purchase = String(this.logisticsForm?.get('acqUnit')?.value ?? '');
    if (!purchase) return this.unidades;
    if (this.isEditMode && this.existingArticle &&
        Number(this.existingArticle.categoryId) === Number(this.selectedCategory?.id)) {
      const original = this.existingArticle.saleUnit ?? this.existingArticle.measurementUnit;
      if (original && original !== purchase && !isMeasuredUnit(purchase)) {
        return [...new Set([purchase, ...this.unidades.filter(isUnitName), original])];
      }
    }
    if (isPackUnit(purchase)) return [...new Set([purchase, ...this.unidades.filter(isUnitName)])];
    return [purchase];
  }

  resetFieldMessage(section: 'identity' | 'logistics' | 'finance', name: string): void {
    this.clearedMessages.add(section + '.' + name);
    if (section === 'identity' && name !== 'name') this.clearedMessages.add('identity.name');
  }
  private validateAgain(section: 'identity' | 'logistics' | 'finance'): void {
    for (const key of Array.from(this.clearedMessages)) if (key.startsWith(section + '.')) this.clearedMessages.delete(key);
  }
  setPricesIncludeIgv(event: Event): void {
    this.pricesIncludeIgv = (event.target as HTMLInputElement).checked;
    this.calculateProfit();
  }

  private cargarUnidades(): void {
    this.measurementUnitsService.getAll().subscribe({
      next: (unidades) => {
        this.todasLasUnidades = unidades;
        this.actualizarUnidadesPermitidas();
        this.cdr.markForCheck();
      },
      error: () => {
        this.toast.error('No se pudieron cargar las unidades de medida.');
      }
    });
  }

  private actualizarUnidadesPermitidas(): void {
    const categoria = this.selectedCategory;

    if (!categoria) {
      this.unidades = [];
      return;
    }

    if (!this.todasLasUnidades.length) return;

    const ids = new Set<number>(
      (categoria.selectedUnitIds ?? []).map(Number)
    );

    // Categorías antiguas sin configuración: compatibilidad temporal.
    const permitidas = ids.size
      ? this.todasLasUnidades.filter(u => ids.has(u.id))
      : this.todasLasUnidades;

    this.unidades = [
      ...new Set(permitidas.map(u => u.unitName.trim()))
    ];

    // En edición, conservar los valores históricos del artículo.
    if (
      this.isEditMode &&
      this.existingArticle &&
      Number(this.existingArticle.categoryId) === Number(categoria.id)
    ) {
      const articulo = this.existingArticle;

      const anteriores = [
        articulo.acquisitionUnit,
        articulo.saleUnit ?? articulo.measurementUnit
      ];

      for (const unidad of anteriores) {
        if (unidad && !this.unidades.includes(unidad)) {
          this.unidades.push(unidad);
        }
      }
    }

    const primeraUnidad = this.unidades[0];
    if (!primeraUnidad) return;

    for (const campo of ['acqUnit', 'saleUnit']) {
      const control = this.logisticsForm.get(campo);

      if (control && !this.unidades.includes(String(control.value))) {
        control.setValue(primeraUnidad, { emitEvent: false });
      }
    }

    this.syncUnitConversion(false);
  }

  ngOnInit(): void {
    this.isEditMode = !!this.data?.id;
    this.isEditLoading = this.isEditMode;
    this.initForms();
    this.setupSubscriptions();
    this.access.me().subscribe({
      next: snapshot => {
        this.masterInventoryId = snapshot.masterInventoryId ?? 0;
        this.canManageSuppliers = snapshot.isDeveloper ||
          snapshot.permissions.includes('MANAGE_MASTER_CATALOG');
        this.cdr.markForCheck();
      },
      error: () => { this.canManageSuppliers = false; this.cdr.markForCheck(); }
    });
    this.cargarUnidades();
    this.loadCatalogs();
    this.loadArticleReferences();
    if (this.isEditMode) {
      this.articleService.getArticle(Number(this.data.id)).subscribe({
        next: (article) => {
          this.existingArticle = article;
          this.applyExistingArticle();
        },
        error: () => {
          this.isEditLoading = false;
          this.cdr.markForCheck();
          this.toast.error('No se pudieron cargar los datos del artículo para editar.');
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.closeMediaPreview();
    this.stopCamera();
    this.stopBarcodeScanner();
    this.closeMultiScannerModal();
    this.releaseObjectUrl('photo');
    this.releaseObjectUrl('voucher');
  }

  initForms(): void {
    this.identityForm = this.fb.group({
      id: [this.data?.id || 0],
      categoryId: [null, Validators.required],
      brandId: [null, Validators.required],
      supplierId: [null],
      barcode: [''],
      sku: [''],
      name: [{ value: '', disabled: true }, Validators.required],
      model: [''],
      presentation: [''],
      serialNumber: [''],
      attr1: [''],
      attr2: [''],
      attr3: [''],
      attr4: [''],
      attr5: [''],
      attr6: ['']
    });

    this.logisticsForm = this.fb.group({
      acqUnit: ['Unidad', Validators.required],
      saleUnit: ['Unidad', Validators.required],
      conversionFactor: [1, [Validators.required, Validators.min(0.01)]],
      initialQuantity: [null],
      stock: [{ value: 0, disabled: true }, [Validators.required, Validators.min(0)]],
      statusId: [null],
      conditionId: [null],
      locationId: [null]
    });

    this.financeForm = this.fb.group({
      acqPrice: [null, Validators.min(0)],
      acqCurrency: ['S/.', Validators.required],
      salePrice: [null, Validators.min(0)],
      saleCurrency: ['S/.', Validators.required]
    });
  }

  get selectedCategory(): any | null {
    const id = this.identityForm?.get('categoryId')?.value;
    return this.categoriasHijas.find(cat => Number(cat.id) === Number(id)) ?? null;
  }

  // Referencias estables: evita recrear los inputs en cada pulsación.
  attributeFields: AttributeField[] = [];
  trackByAttribute(_index: number, field: AttributeField): string { return field.control; }

  private refreshAttributeFields(category: any | null): void {
    this.attributeFields = [];
    if (category) {
      for (let i = 1; i <= 6; i++) {
        const label = category[`label${i}`];
        if (typeof label === 'string' && label.trim()) {
          this.attributeFields.push({ control: `attr${i}`, label: label.trim() });
        }
      }
    }
    if (!this.attributeFields.length && this.activeSubTab === 'attributes') {
      this.activeSubTab = 'general';
    }
  }

  get isIdentityComplete(): boolean {
    if (!this.identityForm || this.identityForm.invalid) return false;
    return String(this.identityForm.get('name')?.value ?? '').trim().length > 0;
  }

  get showNameError(): boolean {
    return this.attemptedNext && !this.clearedMessages.has('identity.name') &&
      !String(this.identityForm.get('name')?.value ?? '').trim();
  }

  isInvalid(section: 'identity' | 'logistics' | 'finance', name: string): boolean {
    const form = section === 'identity' ? this.identityForm :
      section === 'logistics' ? this.logisticsForm : this.financeForm;
    const control = form?.get(name);
    if (!control) return false;
    const wasSubmitted = section === 'identity' ? this.attemptedNext :
      section === 'logistics' ? this.attemptedLogistics : this.attemptedSave;
    return !!control.invalid && (control.touched || wasSubmitted) &&
      !this.clearedMessages.has(section + '.' + name);
  }

  loadCatalogs(): void {
    this.loadCategories();
    this.loadBrands();
  }

  private normalizeReferenceKey(value: string | null | undefined): string {
    return String(value ?? '').trim().toLocaleLowerCase('es')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  private currencyKind(code: string | null | undefined): 'PEN' | 'USD' | 'EUR' | null {
    const value = String(code ?? '').trim().toUpperCase();
    if (value === 'PEN' || value === 'S/.' || value === 'S/' || value.includes('SOL')) return 'PEN';
    if (value === 'USD' || value === '$' || value.includes('DOLAR')) return 'USD';
    if (value === 'EUR' || value === '€' || value.includes('EURO')) return 'EUR';
    return null;
  }

  private loadArticleReferences(): void {
    this.isLoadingReferences = true;
    this.supplierError = '';
    this.parameterError = '';
    this.currencyError = '';
    forkJoin({
      suppliers: this.referenceData.suppliers().pipe(catchError(() => {
        this.supplierError = 'No se pudieron cargar los proveedores del catálogo maestro.';
        this.toast.error(this.supplierError, 'Catálogo de proveedores');
        return of([] as ArticleSupplierReference[]);
      })),
      parameters: this.referenceData.parameters().pipe(catchError(() => {
        this.parameterError = 'No se pudieron cargar los parámetros de la empresa.';
        this.toast.error(this.parameterError, 'Parámetros de artículos');
        return of([] as ArticleParameterReference[]);
      })),
      currencies: this.referenceData.currencies().pipe(catchError(() => {
        this.currencyError = 'No se pudieron cargar las monedas disponibles.';
        this.toast.error(this.currencyError, 'Catálogo de monedas');
        return of([] as CurrencyReference[]);
      }))
    }).subscribe(({ suppliers, parameters, currencies }) => {
      this.proveedores = (suppliers || []).filter(x => x.isActive)
        .sort((a, b) => a.businessName.localeCompare(b.businessName, 'es'));
      const available = parameters || [];
      this.estados = available.filter(x => this.normalizeReferenceKey(x.parameterType) === 'estado')
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      this.condiciones = available.filter(x => this.normalizeReferenceKey(x.parameterType) === 'condicion')
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      this.ubicaciones = available.filter(x => this.normalizeReferenceKey(x.parameterType) === 'ubicacion')
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
      this.monedas = (currencies || [])
        .filter(x => String(x.currencyCode ?? '').trim().length > 0)
        .map(x => ({
          id: x.id,
          code: String(x.currencyCode).trim(),
          label: String(x.currencyName) + ' (' + String(x.currencyCode).trim() + ')',
          rate: this.currencyKind(x.currencyCode) === 'PEN' ? 1 : null,
          rateDate: null
        }));
      const baseParameter = available.find(x => this.normalizeReferenceKey(x.parameterType) === 'monedabase');
      const configuredCurrencyId = Number(baseParameter?.name);
      const defaultCurrency = this.monedas.find(x => x.id === configuredCurrencyId)
        ?? this.monedas.find(x => this.currencyKind(x.code) === 'PEN')
        ?? this.monedas[0];
      if (!this.isEditMode && defaultCurrency) {
        this.financeForm.patchValue({
          acqCurrency: defaultCurrency.code,
          saleCurrency: defaultCurrency.code
        }, { emitEvent: false });
      }
      this.isLoadingReferences = false;
      if (this.currencyError || !this.monedas.length) {
        if (!this.currencyError) { this.currencyError = 'El catálogo de monedas no contiene opciones disponibles.'; this.toast.error(this.currencyError, 'Catálogo de monedas'); }
      } else {
        this.loadDailyExchangeRates();
      }
      this.applyExistingArticle();
      this.cdr.markForCheck();
    });
  }

  private loadDailyExchangeRates(): void {
    const usd$ = this.referenceData.todayExchangeRate('USD').pipe(catchError(() => of(null)));
    const eur$ = this.referenceData.todayExchangeRate('EUR').pipe(catchError(() => of(null)));
    forkJoin({ usd: usd$, eur: eur$ }).subscribe(({ usd, eur }) => {
      this.monedas = this.monedas.map(currency => {
        const kind = this.currencyKind(currency.code);
        const quotation = kind === 'USD' ? usd : kind === 'EUR' ? eur : null;
        if (kind === 'PEN') return { ...currency, rate: 1, rateDate: null };
        return {
          ...currency,
          rate: quotation && Number(quotation.sellPrice) > 0
            ? Number(quotation.sellPrice)
            : null,
          rateDate: quotation?.date ?? null
        };
      });

      // Lógica para el nuevo recuadro visual de tipo de cambio
      if (usd || eur) {
        this.exchangeRatesInfo = {
          date: (usd?.date || eur?.date || '').slice(0, 10),
          usd: Number(usd?.sellPrice) || 0,
          eur: Number(eur?.sellPrice) || 0
        };
      }

      this.calculateProfit();
      this.cdr.markForCheck();
    });
  }

  loadCategories(refresh = false): void {
    this.isLoadingCategories = true;
    this.categoriesError = '';
    this.categoryService.getCategories(refresh).subscribe({
      next: (cats) => {
        this.categoriasHijas = (Array.isArray(cats) ? cats : [])
          .filter(c => c.isActive && c.parentCategoryId != null && Number(c.parentCategoryId) > 0)
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        
        this.isLoadingCategories = false;
        if (!this.categoriasHijas.length) {
          this.categoriesError = 'La API no devolvió categorías hijas activas.';
          this.toast.warning(this.categoriesError, 'Categorías');
        }
        const currentId = this.identityForm.get('categoryId')?.value;
        if (currentId != null && !this.categoriasHijas.some(c => Number(c.id) === Number(currentId))) {
          this.identityForm.get('categoryId')?.setValue(null);
        } else if (currentId != null) {
          this.handleCategoryChange(currentId);
        }
        this.applyExistingArticle();
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.isEditLoading = false;
        this.isLoadingCategories = false;
        this.categoriasHijas = [];
        this.categoriesError = error.status === 0
          ? 'No se pudo conectar con la API de categorías.'
          : `No se pudieron cargar las categorías (HTTP ${error.status}).`;
        this.toast.error(this.categoriesError, 'Categorías');
        this.cdr.markForCheck();
      }
    });
  }

  loadBrands(selectedBrandId?: number, refresh = false): void {
    this.isLoadingBrands = true;
    this.brandsError = '';
    this.brandService.getBrands(refresh).subscribe({
      next: (brands) => {
        this.marcasGlobales = (Array.isArray(brands) ? brands : [])
          .filter(b => b.isActive);
        this.isLoadingBrands = false;
        this.filterBrandsForSelectedCategory();
        this.generateAutoName();
        if (selectedBrandId != null) {
          const brand = this.marcasFiltradas.find(b => Number(b.id) === Number(selectedBrandId));
          if (brand) this.identityForm.get('brandId')?.setValue(brand.id);
          else { this.brandsError = 'La nueva marca no aparece aún en el catálogo. Actualiza el listado.'; this.toast.warning(this.brandsError, 'Marcas'); }
        }
        this.applyExistingArticle();
        this.cdr.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.isEditLoading = false;
        this.isLoadingBrands = false;
        this.brandsError = error.status === 0
          ? 'No se pudo conectar con la API de marcas.'
          : `No se pudieron cargar las marcas (HTTP ${error.status}).`;
        this.toast.error(this.brandsError, 'Marcas');
        this.cdr.markForCheck();
      }
    });
  }

  /** Aplica los datos de edición UNA sola vez, después de recibir artículo, categorías y marcas. */
  private applyExistingArticle(): void {
    if (this.editHydrated || !this.existingArticle || this.isLoadingBrands ||
        this.isLoadingCategories || !this.categoriasHijas.length || !this.marcasGlobales.length) return;
    const a = this.existingArticle;
    if (!this.categoriasHijas.some(c => Number(c.id) === Number(a.categoryId))) {
      this.isEditLoading = false;
      this.cdr.markForCheck();
      this.toast.warning('La categoría del artículo no está disponible para edición.');
      return;
    }
    this.editHydrated = true;
    this.identityForm.get('categoryId')?.setValue(a.categoryId, { emitEvent: false });
    this.handleCategoryChange(a.categoryId);
    const detail: ArticleDetail | undefined = (a.details ?? a.articleDetails ?? [])[0];
    let attrs: Record<string, string> = {};
    try { attrs = a.characteristics ? JSON.parse(a.characteristics) : {}; } catch { /* dato legado libre */ }
    this.identityForm.patchValue({
      id: a.id, categoryId: a.categoryId, brandId: a.brandId ?? null,
      supplierId: a.supplierId ?? null,
      barcode: a.barcode ?? '', sku: a.code ?? '', name: a.name,
      model: a.model ?? '', presentation: a.presentation ?? '',
      serialNumber: a.serialNumber ?? detail?.serialNumber ?? '',
      attr1: detail?.attr1 ?? attrs['attr1'] ?? '',
      attr2: detail?.attr2 ?? attrs['attr2'] ?? '',
      attr3: detail?.attr3 ?? attrs['attr3'] ?? '',
      attr4: detail?.attr4 ?? attrs['attr4'] ?? '',
      attr5: detail?.attr5 ?? attrs['attr5'] ?? '',
      attr6: detail?.attr6 ?? attrs['attr6'] ?? ''
    }, { emitEvent: false });
    this.logisticsForm.patchValue({
      acqUnit: a.acquisitionUnit ?? 'Unidad', saleUnit: a.saleUnit ?? a.measurementUnit ?? 'Unidad',
      conversionFactor: a.conversionFactor ?? 1, stock: a.stock,
      initialQuantity: a.stock / Math.max((fixedUnitFactor(String(a.acquisitionUnit ?? '')) ?? Number(a.conversionFactor)) || 1, 0.01),
      statusId: a.statusId ?? null,
      conditionId: a.conditionId ?? null,
      locationId: a.locationId ?? null
    }, { emitEvent: false });
    this.actualizarUnidadesPermitidas();
    this.syncUnitConversion(false);
    this.financeForm.patchValue({
      acqPrice: a.acquisitionPrice ?? null,
      acqCurrency: a.acquisitionCurrency ?? 'S/.',
      salePrice: a.salePrice ?? null,
      saleCurrency: a.saleCurrency ?? 'S/.'
    }, { emitEvent: false });
    this.filterBrandsForSelectedCategory();
    this.identityForm.get('brandId')?.setValue(a.brandId ?? null, { emitEvent: false });
    this.generateAutoName();
    // El nombre histórico se mantiene intacto hasta que el usuario cambie un dato.
    this.identityForm.get('name')?.setValue(a.name, { emitEvent: false });
    if (a.mainPhotoPath) this.loadExistingMedia(a.id, 'photo');
    if (a.mainVoucherPath) this.loadExistingMedia(a.id, 'voucher');
    this.isEditLoading = false;
    this.cdr.markForCheck();
  }

  private loadExistingMedia(id: number, kind: 'photo' | 'voucher'): void {
    this.articleService.getMedia(id, kind).subscribe({
      next: blob => {
        if (kind === 'photo') {
          const url = URL.createObjectURL(blob);
          this.releaseObjectUrl('photo');
          this.photoObjectUrl = url;
          this.mainPhotoPreview = url;
        } else {
          this.releaseObjectUrl('voucher');
          this.isVoucherPdf = this.isPdfMedia(blob.type, this.existingArticle?.mainVoucherPath);
          const previewBlob = this.isVoucherPdf && blob.type.toLowerCase() !== 'application/pdf'
            ? new Blob([blob], { type: 'application/pdf' })
            : blob;
          this.voucherObjectUrl = URL.createObjectURL(previewBlob);
          this.voucherPreview = this.voucherObjectUrl;
        }
        this.cdr.markForCheck();
      },
      error: () => { /* Archivo legado no encontrado, se puede reemplazar. */ }
    });
  }

  private filterBrandsForSelectedCategory(): void {
    const categoryId = this.identityForm.get('categoryId')?.value;
    this.marcasFiltradas = categoryId == null ? [] : this.marcasGlobales
      .filter(b => Number(b.categoryId) === Number(categoryId))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const brandId = this.identityForm.get('brandId')?.value;
    if (brandId != null && !this.marcasFiltradas.some(b => Number(b.id) === Number(brandId))) {
      this.identityForm.get('brandId')?.setValue(null);
    }
  }

  setupSubscriptions(): void {
    this.identityForm.get('categoryId')?.valueChanges.subscribe(catId => this.handleCategoryChange(catId));
    const identityControls = [
      'brandId', 'barcode', 'sku', 'model', 'presentation', 'serialNumber',
      'attr1', 'attr2', 'attr3', 'attr4', 'attr5', 'attr6'
    ];
    identityControls.forEach(name => {
      this.identityForm.get(name)?.valueChanges.subscribe(() => this.generateAutoName());
    });
    ['acqPrice', 'salePrice', 'acqCurrency', 'saleCurrency'].forEach(name => {
      this.financeForm.get(name)?.valueChanges.subscribe(() => this.calculateProfit());
    });
    ['acqUnit', 'saleUnit', 'conversionFactor', 'initialQuantity'].forEach(name => {
      this.logisticsForm.get(name)?.valueChanges.subscribe(() => {
        this.resetFieldMessage('logistics', name);
        this.syncUnitConversion(name === 'acqUnit' || name === 'saleUnit');
      });
    });
  }

  private syncUnitConversion(unitsChanged = false): void {
    const initial = this.logisticsForm.get('initialQuantity');
    const factor = this.logisticsForm.get('conversionFactor');
    const stock = this.logisticsForm.get('stock');
    const purchase = this.logisticsForm.get('acqUnit');
    const sale = this.logisticsForm.get('saleUnit');
    const purchaseName = String(purchase?.value ?? '');
    const purchaseChanged = !!this.previousPurchaseUnit && this.previousPurchaseUnit !== purchaseName;
    this.previousPurchaseUnit = purchaseName;
    if (purchaseChanged && !this.isEditMode) {
      initial?.setValue(null, {emitEvent:false});
      if (fixedUnitFactor(purchaseName) === null) factor?.setValue(null, {emitEvent:false});
    }
    const serialized = this.currentTrackingMode === 'Serializado';
    const editingSerialized = serialized && this.isEditMode;
    if (isMeasuredUnit(purchaseName)) {
      if (sale?.value !== purchaseName) sale?.setValue(purchaseName, {emitEvent:false});
      if (sale?.enabled) sale.disable({emitEvent:false});
    } else {
      if (sale?.disabled) sale.enable({emitEvent:false});
      if (purchaseName && !this.saleUnits.includes(String(sale?.value ?? ''))) {
        const unitOption = this.saleUnits.find(isUnitName);
        sale?.setValue(unitOption ?? this.saleUnits[0] ?? purchaseName, {emitEvent:false});
      }
    }
    const saleName = String(sale?.value ?? '');
    const conversion = isUnitConversion(purchaseName, saleName);
    const fixed = conversion ? fixedUnitFactor(purchaseName) : null;
    this.initialQuantityLabel = quantityLabel(purchaseName);
    const existingStock = Number(stock?.value);
    if (conversion) {
      if (fixed !== null) factor?.setValue(fixed, {emitEvent:false});
      factor?.setValidators([Validators.required, Validators.min(1), Validators.pattern(/^[1-9]\d*$/)]);
      initial?.setValidators([Validators.required, Validators.min(serialized ? 1 : 0),
        Validators.pattern(serialized ? /^[1-9]\d*$/ : /^\d+$/)]);
      if (editingSerialized) {
        const ratio = Number(factor?.value);
        initial?.setValue(ratio > 0 ? existingStock / ratio : null, {emitEvent:false});
        initial?.clearValidators();
      } else {
        const quantity = Number(initial?.value);
        const ratio = Number(factor?.value);
        const valid = validPieces(initial?.value, serialized) && validPieces(factor?.value, true);
        stock?.setValue(valid ? quantity * ratio : null, {emitEvent:false});
      }
    } else {
      initial?.clearValidators();
      initial?.setValue(null, {emitEvent:false});
      factor?.setValidators([Validators.required, Validators.min(1)]);
      factor?.setValue(1, {emitEvent:false});
    }
    const stockValidators = serialized
      ? [Validators.required, Validators.min(1), Validators.max(1000), Validators.pattern(/^[1-9]\d*$/)]
      : isMeasuredUnit(saleName)
        ? [Validators.required, Validators.min(0), Validators.pattern(/^\d+(?:\.\d{1,2})?$/)]
        : [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)];
    stock?.setValidators(stockValidators);
    if (!this.selectedCategory || editingSerialized) stock?.disable({emitEvent:false});
    else stock?.enable({emitEvent:false});
    factor?.updateValueAndValidity({emitEvent:false});
    initial?.updateValueAndValidity({emitEvent:false});
    stock?.updateValueAndValidity({emitEvent:false});
    this.calculateProfit();
  }

  /** Valida de inmediato el valor tecleado, sin esperar a "Siguiente". */
  onUnitQuantityInput(field: 'stock' | 'initialQuantity' | 'conversionFactor'): void {
    const control = this.logisticsForm.get(field);
    if (!control || control.disabled) return;
    this.clearedMessages.delete('logistics.' + field);
    control.markAsTouched();
    control.updateValueAndValidity({ emitEvent: false });
    this.cdr.markForCheck();
  }

  /** Si la cantidad sigue inválida al salir, devuelve el foco al campo. */
  onUnitQuantityBlur(field: 'stock' | 'initialQuantity' | 'conversionFactor', event: FocusEvent): void {
    this.onUnitQuantityInput(field);
  }

  setStep(step: number): void {
    if (step < 1 || step > 3 || step === this.currentStep) return;
    if (step > 1 && !this.isIdentityComplete) {
      this.goNextFromIdentity();
      return;
    }
    if (step > 2 && this.logisticsForm.invalid) {
      this.goNextFromLogistics();
      return;
    }
    if (step !== 1) this.stopCamera();
    this.currentStep = step;
    this.attemptedNext = false;
  }

  setSubTab(tab: 'general' | 'attributes' | 'images'): void {
    if (tab === 'attributes' && !this.attributeFields.length) return;
    if (tab !== 'images') this.stopCamera();
    this.activeSubTab = tab;
  }

  goNextFromIdentity(): void {
    this.validateAgain('identity');
    this.attemptedNext = true;
    this.identityForm.markAllAsTouched();
    if (!this.isIdentityComplete) {
      // El nombre se muestra en Atributos únicamente cuando la categoría los configura.
      const needsName = !String(this.identityForm.get('name')?.value ?? '').trim();
      const identificationComplete = ['categoryId', 'brandId', 'barcode', 'sku', 'serialNumber']
        .every(key => !this.identityForm.get(key)?.invalid);
      this.activeSubTab = needsName && identificationComplete && this.attributeFields.length > 0
        ? 'attributes' : 'general';
      this.toast.warning('Completa los datos requeridos de Identidad.');
      return;
    }
    this.stopCamera();
    this.currentStep = 2;
  }

  goNextFromLogistics(): void {
    this.validateAgain('logistics');
    this.attemptedLogistics = true;
    this.logisticsForm.markAllAsTouched();
    if (this.logisticsForm.invalid) {
      this.toast.warning('Revisa los datos de Logística.');
      return;
    }
    this.currentStep = 3;
  }

  handleCategoryChange(catId: number | string | null): void {
    const category = this.categoriasHijas.find(cat => Number(cat.id) === Number(catId));
    this.currentTrackingMode = '';
    this.refreshAttributeFields(category);
    this.marcasFiltradas = [];
    this.identityForm.get('brandId')?.setValue(null, { emitEvent: false });

    const barcode = this.identityForm.get('barcode');
    const sku = this.identityForm.get('sku');
    const serial = this.identityForm.get('serialNumber');
    barcode?.clearValidators();
    sku?.clearValidators();
    serial?.clearValidators();

    if (!category || catId == null) {
      this.logisticsForm.get('stock')?.disable({ emitEvent: false });
      this.identityForm.get('name')?.setValue('', { emitEvent: false });
      this.identityForm.get('name')?.disable({ emitEvent: false });
    } else {
      const mode = String(category.trackingMode ?? '0').toLowerCase();
      this.currentTrackingMode = (mode === 'serialized' || mode === 'serializado' || mode === '1') ? 'Serializado'
        : (mode === 'bulk' || mode === 'a granel' || mode === '2') ? 'A Granel' : 'Estándar';

      this.filterBrandsForSelectedCategory();

      if (this.currentTrackingMode === 'Serializado') {
        serial?.setValidators(Validators.required);
        const stock = this.logisticsForm.get('stock');
        stock?.setValidators([Validators.required, Validators.min(1), Validators.max(1000), Validators.pattern(/^[1-9]\d*$/)]);
        if (!this.isEditMode) {
          stock?.setValue(1, { emitEvent: false });
          stock?.enable({ emitEvent: false });
          this.extraSerialNumbers = [];
        } else stock?.disable({ emitEvent: false });
        stock?.updateValueAndValidity({ emitEvent: false });
      } else {
        if (this.currentTrackingMode === 'A Granel') sku?.setValidators(Validators.required);
        else barcode?.setValidators(Validators.required);
        const stock = this.logisticsForm.get('stock');
        stock?.setValidators([Validators.required, Validators.min(0)]);
        stock?.enable({ emitEvent: false });
        stock?.updateValueAndValidity({ emitEvent: false });
      }
    }

    [barcode, sku, serial].forEach(control => control?.updateValueAndValidity({ emitEvent: false }));
    this.actualizarUnidadesPermitidas();
    this.syncUnitConversion(false);
    this.generateAutoName();
  }

  manageSupplier(editing: boolean): void {
    const category = this.selectedCategory;
    if (!this.canManageSuppliers || !category) return;
    const currentId = Number(this.identityForm.get('supplierId')?.value);
    const selected = editing
      ? this.proveedores.find(supplier => Number(supplier.id) === currentId) ?? null
      : null;
    if (editing && !selected) return;

    const dialogRef = this.modalStandards.open(ArticleSupplierDialogComponent, 'mainForm', {
      panelClass: 'inv-seven-modal',
      width: 'min(900px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      disableClose: true,
      autoFocus: false,
      restoreFocus: true,
      data: { masterInventoryId: this.masterInventoryId, supplier: selected }
    });

    dialogRef.afterClosed().subscribe((saved?: ArticleSupplierReference) => {
      if (!saved || !saved.id) return;
      const exists = this.proveedores.some(item => Number(item.id) === Number(saved.id));
      this.proveedores = exists
        ? this.proveedores.map(item => Number(item.id) === Number(saved.id) ? { ...item, ...saved } : item)
        : [...this.proveedores, saved];
      this.proveedores.sort((a, b) => a.businessName.localeCompare(b.businessName, 'es'));
      this.identityForm.get('supplierId')?.setValue(saved.id);
      this.identityForm.get('supplierId')?.markAsDirty();
      this.toast.success(
        selected ? 'Proveedor actualizado y asociado al artículo.' : 'Proveedor registrado y asociado al artículo.'
      );
      this.cdr.markForCheck();
    });
  }

  agregarNuevaMarca(): void {
    const category = this.selectedCategory;
    if (!category) {
      this.toast.warning('Primero selecciona una categoría hija.');
      return;
    }

    const data: BrandDialogData = {
      categoryId: Number(category.id),
      categoryName: String(category.name),
      inventoryId: Number(category.inventoryId),
      selectedBrandId: this.identityForm.get('brandId')?.value ?? null
    };
    const dialogRef = this.modalStandards.open(BrandDialogComponent, 'subTask', {
      width: '530px',
      maxWidth: 'calc(100vw - 20px)',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      disableClose: true,
      data
    });
    // Si el servidor creó o reutilizó un ID, el artículo lo selecciona automáticamente.
    dialogRef.afterClosed().subscribe((changed?: boolean | { brandId: number }) => {
      if (changed) this.loadBrands(typeof changed === 'object' ? changed.brandId : undefined, true);
    });
  }

  generateAutoName(): void {
    const category = this.selectedCategory;
    const nameControl = this.identityForm.get('name');
    if (!category || !nameControl) return;

    const formula = String(category.namingMethod || 'Nombre');
    if (formula.toLowerCase() === 'nombre') {
      nameControl.enable({ emitEvent: false });
      return;
    }
    nameControl.disable({ emitEvent: false });

    const brandId = this.identityForm.get('brandId')?.value;
    const brand = this.marcasFiltradas.find(m => Number(m.id) === Number(brandId))?.name || '';
    const values: Record<string, string> = {
      Marca: brand,
      Código: this.stringValue('sku') || this.stringValue('barcode'),
      Modelo: this.stringValue('model'),
      'Pres.': this.stringValue('presentation'),
      Serie: this.stringValue('serialNumber')
    };
    for (let i = 1; i <= 6; i++) {
      const label = category[`label${i}`];
      if (typeof label === 'string' && label.trim()) values[label.trim()] = this.stringValue(`attr${i}`);
    }

    let result = formula;
    for (const [token, value] of Object.entries(values)) {
      result = result.replace(new RegExp(`\\[${this.escapeRegExp(token)}\\]`, 'gi'), value);
    }
    result = result
      .replace(/\[[^\]]+\]/g, '')
      .replace(/\s*([+|/,\-])\s*(?=[+|/,\-]|$)/g, '')
      // '+' concatena etiquetas de la fórmula, pero jamás se muestra al usuario.
      .replace(/\s*\+\s*/g, ' ')
      .replace(/^\s*[|/,.;:\-]+\s*|\s*[|/,.;:\-]+\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    nameControl.setValue(result, { emitEvent: false });
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private stringValue(control: string): string {
    return String(this.identityForm.get(control)?.value ?? '').trim();
  }

  /** Abre la cámara tras la pulsación del usuario. Si falla, intenta abrir el selector de imágenes. */
  async openPhotoCapture(photoInput: HTMLInputElement): Promise<void> {
    if (this.isOpeningCamera || this.isCameraOpen) return;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      photoInput.click();
      return;
    }

    this.isOpeningCamera = true;
    const requestId = ++this.cameraRequestId;
    try {
      // getUserMedia detecta una cámara disponible y solicita permiso cuando corresponde.
      // No se depende de enumerateDevices(), que puede ocultar cámaras sin permiso.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } }
      });
      if (requestId !== this.cameraRequestId) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      this.cameraStream = stream;
      this.isCameraOpen = true;
      this.cdr.detectChanges(); // El <video> existe después de actualizar *ngIf.
      const video = this.cameraVideo?.nativeElement;
      if (!video) throw new Error('No se pudo inicializar la vista de cámara.');
      video.srcObject = stream;
      await video.play();
    } catch {
      if (requestId === this.cameraRequestId) {
        this.stopCamera();
        this.toast.warning('No se pudo usar la cámara. Selecciona una imagen del equipo.');
        photoInput.click();
      }
    } finally {
      if (requestId === this.cameraRequestId) this.isOpeningCamera = false;
      this.cdr.markForCheck();
    }
  }

  async capturePhoto(): Promise<void> {
    const video = this.cameraVideo?.nativeElement;
    if (!this.isCameraOpen || !video || this.isCapturingPhoto) return;
    if (!video.videoWidth || !video.videoHeight) {
      this.toast.warning('La cámara aún no está lista.');
      return;
    }

    this.isCapturingPhoto = true;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo preparar la captura.');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('No se pudo generar la fotografía.');
      const file = new File([blob], `foto-articulo-${Date.now()}.jpg`, { type: 'image/jpeg' });
      this.setPhotoFile(file);
    } catch {
      this.toast.error('No se pudo capturar la fotografía. Intenta nuevamente.');
    } finally {
      this.isCapturingPhoto = false;
      this.cdr.markForCheck();
    }
  }

  stopCamera(): void {
    ++this.cameraRequestId; // Invalida solicitudes de permiso que sigan abiertas.
    this.cameraStream?.getTracks().forEach(track => track.stop());
    this.cameraStream = null;
    const video = this.cameraVideo?.nativeElement;
    if (video) video.srcObject = null;
    this.isCameraOpen = false;
    this.isOpeningCamera = false;
  }

  togglePhotoActions(): void { this.photoActionsOpen = !this.photoActionsOpen; }

  toggleVoucherActions(): void { this.voucherActionsOpen = !this.voucherActionsOpen; }

  runVoucherAction(action: 'preview' | 'change' | 'remove', voucherInput: HTMLInputElement): void {
    this.voucherActionsOpen = false;
    if (action === 'preview') {
      this.openMediaPreview('voucher');
    } else if (action === 'change') {
      voucherInput.click();
    } else {
      this.removeFile('voucher');
    }
    this.cdr.markForCheck();
  }

  runPhotoAction(action: 'camera' | 'change' | 'remove', photoInput: HTMLInputElement): void {
    this.photoActionsOpen = false;
    if (action === 'camera') this.openPhotoCapture(photoInput);
    else if (action === 'change') photoInput.click();
    else this.removeFile('photo');
    this.cdr.markForCheck();
  }

  openMediaPreview(kind: 'photo' | 'voucher'): void {
    const available = kind === 'photo' ? !!this.mainPhotoPreview : !!this.voucherPreview;
    if (!available) return;

    this.mediaPreviewKind = kind;
    this.mediaPreviewPdfUrl = kind === 'voucher' && this.isVoucherPdf && this.voucherPreview
      ? this.sanitizer.bypassSecurityTrustResourceUrl(this.voucherPreview)
      : null;
    this.resetMediaZoom();
    const dialog = this.mediaViewer?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }

  closeMediaPreview(): void {
    const dialog = this.mediaViewer?.nativeElement;
    if (dialog?.open) dialog.close();
    this.mediaPreviewKind = null;
    this.mediaPreviewPdfUrl = null;
    this.resetMediaZoom();
  }

  onMediaPreviewClosed(): void {
    this.mediaPreviewKind = null;
    this.mediaPreviewPdfUrl = null;
    this.resetMediaZoom();
  }

  onMediaBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeMediaPreview();
  }

  // El porcentaje se mantiene como entero para evitar redondeos tras varios clics.
  // Permite valores escritos libremente entre 25 % y 500 %.
  private setMediaZoomPercent(percent: number): void {
    if (!Number.isFinite(percent)) return;
    this.mediaPreviewZoom = Math.round(Math.max(25, Math.min(500, percent))) / 100;
  }

  adjustMediaZoom(deltaPercent: number): void {
    this.setMediaZoomPercent(this.mediaZoomPercent + deltaPercent);
  }

  onMediaZoomInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value.trim()) this.setMediaZoomPercent(Number(input.value));
    input.value = String(this.mediaZoomPercent);
  }

  resetMediaZoom(): void {
    this.mediaPreviewZoom = 1;
    this.mediaPanX = 0;
    this.mediaPanY = 0;
    this.isMediaDragging = false;
    this.mediaPointerId = null;
  }

  // Pointer Events: funciona con mouse, lápiz y gestos táctiles.
  // La captura del puntero permite arrastrar incluso al salir del recuadro.
  onMediaPointerDown(event: PointerEvent): void {
    if (!this.mediaPreviewKind || (this.mediaPreviewKind === 'voucher' && this.isVoucherPdf)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.mediaPointerId !== null) return;

    this.mediaPointerId = event.pointerId;
    this.isMediaDragging = true;
    this.mediaDragOriginX = event.clientX;
    this.mediaDragOriginY = event.clientY;
    this.mediaDragStartX = this.mediaPanX;
    this.mediaDragStartY = this.mediaPanY;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  onMediaPointerMove(event: PointerEvent): void {
    if (this.mediaPointerId !== event.pointerId) return;
    this.mediaPanX = this.mediaDragStartX + event.clientX - this.mediaDragOriginX;
    this.mediaPanY = this.mediaDragStartY + event.clientY - this.mediaDragOriginY;
  }

  onMediaPointerUp(event: PointerEvent): void {
    if (this.mediaPointerId !== event.pointerId) return;
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    this.mediaPointerId = null;
    this.isMediaDragging = false;
  }

  onFileSelected(event: Event, type: 'photo' | 'voucher'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // Elegir de nuevo el mismo archivo también dispara (change).
    if (!file) return;

    const isImage = file.type.startsWith('image/');
    const isPdf = this.isPdfMedia(file.type, file.name);
    if ((type === 'photo' && !isImage) || (type === 'voucher' && !isImage && !isPdf)) {
      this.toast.warning(type === 'photo' ? 'Selecciona un archivo de imagen.' : 'Selecciona una imagen o un PDF.');
      return;
    }

    if (type === 'photo') this.setPhotoFile(file);
    else this.setVoucherFile(file, isPdf);
  }

  private setPhotoFile(file: File): void {
    if (this.mediaPreviewKind === 'photo') this.closeMediaPreview();
    this.stopCamera();
    this.releaseObjectUrl('photo');
    this.removedPhoto = false;
    this.mainPhotoFile = file;
    this.photoObjectUrl = URL.createObjectURL(file);
    this.mainPhotoPreview = this.photoObjectUrl;
    this.cdr.markForCheck();
  }

  private isPdfMedia(contentType: string, fileNameOrPath?: string | null): boolean {
    const mime = String(contentType || '').split(';', 1)[0].trim().toLowerCase();
    return mime === 'application/pdf' || /\.pdf(?:$|[?#])/i.test(String(fileNameOrPath || ''));
  }

  private setVoucherFile(file: File, isPdf: boolean): void {
    if (this.mediaPreviewKind === 'voucher') this.closeMediaPreview();
    this.releaseObjectUrl('voucher');
    this.removedVoucher = false;
    this.voucherFile = file;
    this.isVoucherPdf = isPdf;
    const previewBlob = isPdf && file.type.toLowerCase() !== 'application/pdf'
      ? new Blob([file], { type: 'application/pdf' })
      : file;
    const objectUrl = URL.createObjectURL(previewBlob);
    this.voucherObjectUrl = objectUrl;
    this.voucherPreview = objectUrl;
    this.voucherActionsOpen = false;
    this.cdr.markForCheck();
  }

  removeFile(type: 'photo' | 'voucher'): void {
    if (this.mediaPreviewKind === type) this.closeMediaPreview();
    if (type === 'photo') {
      this.stopCamera();
      this.releaseObjectUrl('photo');
      this.mainPhotoFile = null;
      this.mainPhotoPreview = null;
      if (this.existingArticle?.mainPhotoPath) this.removedPhoto = true;
    } else {
      this.releaseObjectUrl('voucher');
      this.voucherFile = null;
      this.voucherPreview = null;
      if (this.existingArticle?.mainVoucherPath) this.removedVoucher = true;
      this.voucherActionsOpen = false;
      this.isVoucherPdf = false;
    }
    this.cdr.markForCheck();
  }

  private releaseObjectUrl(type: 'photo' | 'voucher'): void {
    const url = type === 'photo' ? this.photoObjectUrl : this.voucherObjectUrl;
    if (url) URL.revokeObjectURL(url);
    if (type === 'photo') this.photoObjectUrl = null;
    else this.voucherObjectUrl = null;
  }

  async scanBarcodeFromImage(event: Event, controlName: string): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.isScanning = true;
    const imageUrl = URL.createObjectURL(file);
    try {
      const result = await this.codeReader.decodeFromImageUrl(imageUrl);
      const text = result.getText();
      if (text) {
        this.identityForm.get(controlName)?.setValue(text);
        this.toast.success(`Código detectado: ${text}`);
      }
    } catch {
      this.toast.warning('No se detectó ningún código en la imagen.');
    } finally {
      URL.revokeObjectURL(imageUrl);
      input.value = '';
      this.isScanning = false;
    }
  }

  calculateProfit(): void {
    const acquisition = Number(this.financeForm.get('acqPrice')?.value);
    const sale = Number(this.financeForm.get('salePrice')?.value);
    const factor = this.requiresUnitConversion ? Number(this.logisticsForm.get('conversionFactor')?.value) : 1;
    if (!(acquisition > 0) || !(sale > 0) || !(factor > 0) || this.financeForm.invalid) {
      this.hasFinancialEstimate = false;
      this.utilityPerUnit = this.marginPercent = this.profitabilityRatio = 0;
      this.igvSalePerUnit = this.igvCostPerUnit = this.igvDifferencePerUnit = 0;
      this.netSalePerUnit = this.netCostPerUnit = 0;
      this.isLoss = false;
      return;
    }
    const acqCurrency = this.monedas.find(m => m.code === this.financeForm.get('acqCurrency')?.value);
    const saleCurrency = this.monedas.find(m => m.code === this.financeForm.get('saleCurrency')?.value);
    const acqRate = acqCurrency?.rate ?? null;
    const saleRate = saleCurrency?.rate ?? null;
    if (acqRate === null || saleRate === null) {
      this.hasFinancialEstimate = false;
      this.utilityPerUnit = this.marginPercent = this.profitabilityRatio = 0;
      this.igvSalePerUnit = this.igvCostPerUnit = this.igvDifferencePerUnit = 0;
      this.netSalePerUnit = this.netCostPerUnit = 0;
      this.isLoss = false;
      this.currencyRateWarning = 'No existe una cotización verificada para la moneda seleccionada. El cálculo de rentabilidad queda deshabilitado.';
      return;
    }
    this.currencyRateWarning = '';
    const costGross = acquisition * acqRate / factor;
    const saleGross = sale * saleRate;
    // Proyección para operaciones gravadas: si el precio incluye impuesto, separa la base.
    // No registra impuestos en el API ni reemplaza un cálculo tributario real.
    const divisor = this.pricesIncludeIgv ? 1 + this.igvRate : 1;
    this.netCostPerUnit = costGross / divisor;
    this.netSalePerUnit = saleGross / divisor;
    this.igvCostPerUnit = this.netCostPerUnit * this.igvRate;
    this.igvSalePerUnit = this.netSalePerUnit * this.igvRate;
    this.igvDifferencePerUnit = this.igvSalePerUnit - this.igvCostPerUnit;
    this.utilityPerUnit = this.netSalePerUnit - this.netCostPerUnit;
    this.marginPercent = this.netCostPerUnit > 0 ? this.utilityPerUnit / this.netCostPerUnit * 100 : 0;
    this.profitabilityRatio = this.netCostPerUnit > 0 ? this.netSalePerUnit / this.netCostPerUnit : 0;
    this.isLoss = this.utilityPerUnit < 0;
    this.hasFinancialEstimate = true;
  }

  onSubmit(): void {
    this.clearedMessages.clear();
    this.attemptedNext = true;
    this.attemptedLogistics = true;
    this.attemptedSave = true;
    this.identityForm.markAllAsTouched();
    this.logisticsForm.markAllAsTouched();
    this.financeForm.markAllAsTouched();

    if (!this.isIdentityComplete) {
      this.currentStep = 1;
      this.activeSubTab = 'general';
      this.toast.warning('Revisa los datos de Identidad.');
      return;
    }
    if (this.logisticsForm.invalid) {
      this.currentStep = 2;
      this.toast.warning('Revisa los datos de Logística.');
      return;
    }
    if (this.financeForm.invalid) {
      this.toast.warning('Revisa los importes de Finanzas.');
      return;
    }

    if (this.isSaving) return;
    const category = this.selectedCategory;
    if (!category || Number(category.inventoryId) <= 0) {
      this.toast.warning('La categoría no tiene un almacén válido. Corrige su configuración.');
      return;
    }
    const identity = this.identityForm.getRawValue();
    const logistics = this.logisticsForm.getRawValue();
    const finance = this.financeForm.getRawValue();
    const mode = this.currentTrackingMode === 'Serializado' ? 1 :
      this.currentTrackingMode === 'A Granel' ? 2 : 0;
    const code = String(identity.sku || identity.barcode || identity.serialNumber || '').trim();
    if (!code) {
      this.toast.warning('Ingresa SKU, código de barras o número de serie.');
      return;
    }
    const attrs: Record<string, string> = {};
    for (let i = 1; i <= 6; i++) attrs[`attr${i}`] = String(identity[`attr${i}`] ?? '').trim();
    const detail: ArticleDetail = {
      serialNumber: String(identity.serialNumber ?? '').trim(),
      attr1: attrs['attr1'], attr2: attrs['attr2'], attr3: attrs['attr3'],
      attr4: attrs['attr4'], attr5: attrs['attr5'], attr6: attrs['attr6'], isActive: true
    };
    // Alta serializada: una serie única, no vacía, por cada unidad de stock.
    // WEBINVENTORY_UNIDADES_INGRESOS_2026_V1: validaciones finales al guardar.
    const purchaseName = String(logistics.acqUnit ?? '');
    const saleName = String(logistics.saleUnit ?? '');
    const converted = isUnitConversion(purchaseName, saleName);
    const physical = isMeasuredUnit(purchaseName);
    if (this.isEditMode && this.existingArticle && Number(this.existingArticle.stock) > 0 &&
        saleName !== String(this.existingArticle.saleUnit ?? this.existingArticle.measurementUnit)) {
      this.currentStep = 2;
      this.toast.warning('No cambies la unidad de stock de un artículo con existencias.');
      return;
    }
    const configurationValid = this.unidades.includes(purchaseName) &&
      (physical ? purchaseName === saleName : (purchaseName === saleName || converted)) &&
      (converted ? validPieces(logistics.initialQuantity, mode === 1) &&
        validPieces(logistics.conversionFactor, true) : true);
    const quantityValid = validQuantity(logistics.stock, saleName, mode === 1);
    if (!configurationValid || !quantityValid) {
      this.currentStep = 2;
      this.toast.warning('Revisa unidades, cantidades y equivalencias en Logística.');
      return;
    }
    const requestedStock = Number(logistics.stock);
    const initialSerials = mode === 1 && !this.isEditMode
      ? [String(identity.serialNumber ?? ''), ...this.extraSerialNumbers.slice(0, Math.max(0, requestedStock - 1))]
          .map(value => String(value ?? '').trim()) : [];
    if (mode === 1 && !this.isEditMode) {
      const unique = new Set(initialSerials.map(value => value.toLocaleUpperCase('es-PE')));
      if (!Number.isInteger(requestedStock) || requestedStock < 1 || requestedStock > 1000 ||
          initialSerials.length !== requestedStock || initialSerials.some(value => !value || value.length > 150) ||
          unique.size !== requestedStock) {
        this.currentStep = 2;
        this.toast.warning('El stock serializado requiere exactamente una serie válida y distinta por unidad.');
        return;
      }
    }
    const targetInventoryId = this.existingArticle?.inventoryId ?? this.inventoryContext.activeInventoryId;
    if (!targetInventoryId) {
      this.toast.warning('Selecciona un inventario de trabajo antes de registrar artículos.');
      return;
    }
    const payload: Partial<Article> & { id: number } = {
      id: this.existingArticle?.id ?? 0,
      inventoryId: Number(targetInventoryId), categoryId: Number(category.id),
      brandId: Number(identity.brandId), supplierId: identity.supplierId == null ? null : Number(identity.supplierId),
      statusId: logistics.statusId == null ? null : Number(logistics.statusId),
      conditionId: logistics.conditionId == null ? null : Number(logistics.conditionId),
      locationId: logistics.locationId == null ? null : Number(logistics.locationId),
      code, barcode: identity.barcode || null,
      name: String(identity.name).trim(), model: identity.model || 'Sin modelo',
      presentation: identity.presentation || null, serialNumber: identity.serialNumber || null,
      tracking: mode, stock: requestedStock,
      measurementUnit: logistics.saleUnit,
      acquisitionUnit: logistics.acqUnit, saleUnit: logistics.saleUnit,
      conversionFactor: Number(logistics.conversionFactor),
      acquisitionPrice: finance.acqPrice == null ? null : Number(finance.acqPrice),
      acquisitionCurrency: finance.acqCurrency,
      salePrice: finance.salePrice == null ? null : Number(finance.salePrice),
      saleCurrency: finance.saleCurrency,
      characteristics: mode === 1 ? null : JSON.stringify(attrs),
      details: mode === 1
        ? (this.isEditMode
            ? (this.hasSeveralExistingSerials ? [] : [{ ...detail, ...(this.existingArticle?.details?.[0]?.id
                ? {id: this.existingArticle.details[0].id, articleId: this.existingArticle.id} : {}) }])
            : initialSerials.map(serialNumber => ({...detail, serialNumber})))
        : undefined,
      actionId: this.existingArticle?.actionId ?? 1,
      isActive: this.existingArticle?.isActive ?? true,
      companyId: this.existingArticle?.companyId ?? 0,
      registrationDate: this.existingArticle?.registrationDate
    };
    this.isSaving = true;
    const request$: Observable<Article | void> = this.isEditMode
      ? this.articleService.updateArticle(payload)
      : this.articleService.createArticle(payload);
    request$.subscribe({
      next: (saved: Article | void) => {
        const articleId = this.existingArticle?.id ?? (saved as Article | undefined)?.id;
        if (!articleId) {
          this.isSaving = false;
          this.toast.error('El servidor no devolvió el ID del artículo.');
          return;
        }
        const mediaOperations: Observable<unknown>[] = [];
        if (this.mainPhotoFile || this.voucherFile)
          mediaOperations.push(this.articleService.uploadMedia(articleId, this.mainPhotoFile, this.voucherFile));
        if (this.removedPhoto && !this.mainPhotoFile)
          mediaOperations.push(this.articleService.deleteMedia(articleId, 'photo'));
        if (this.removedVoucher && !this.voucherFile)
          mediaOperations.push(this.articleService.deleteMedia(articleId, 'voucher'));
        (mediaOperations.length ? forkJoin(mediaOperations) : of([])).subscribe({
          next: () => {
            this.isSaving = false;
            this.toast.success('Artículo y archivos guardados correctamente.');
            this.dialogRef.close({ created: !this.isEditMode, tracking: mode, articleId });
          },
          error: (error: HttpErrorResponse) => {
            this.isSaving = false;
            this.toast.warning(`Artículo guardado, pero falló el archivo: ${this.readApiError(error)}`);
            this.dialogRef.close({ created: !this.isEditMode, tracking: mode, articleId });
          }
        });
      },
      error: (error: HttpErrorResponse) => {
        this.isSaving = false;
        this.toast.error(this.readApiError(error));
      }
    });
  }

  private readApiError(error: HttpErrorResponse): string {
    const body = error.error;
    if (typeof body === 'string') return body.slice(0, 260);
    return String(body?.error ?? body?.title ?? body?.message ?? `HTTP ${error.status}`);
  }

  // Inicia el escáner de código de barras usando la cámara del dispositivo en tiempo real.
  async openBarcodeScanner(targetControl: string): Promise<void> {
    this.currentScanTarget = targetControl;
    this.isScanningLive = true;
    this.cdr.detectChanges();

    // Le damos a Angular 50ms para que el elemento <video id="video"> exista realmente en el DOM
    setTimeout(async () => {
      const videoElement = document.getElementById('video') as HTMLVideoElement;
      if (!videoElement) {
        this.toast.error('Error al inicializar el visor de la cámara.');
        this.isScanningLive = false;
        this.cdr.markForCheck();
        return;
      }

      try {
        const videoInputDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (videoInputDevices.length === 0) throw new Error('No se encontraron cámaras');

        let selectedDeviceId = videoInputDevices[0].deviceId;
        const backCamera = videoInputDevices.find((device: any) => 
          device.label.toLowerCase().includes('back') || device.label.toLowerCase().includes('trasera')
        );
        
        if (backCamera) selectedDeviceId = backCamera.deviceId;

        // Limpiamos el valor previo del input para que se vea el cambio si el usuario escanea otro distinto
        this.identityForm.get(this.currentScanTarget)?.setValue('');

        const readerConfig = this.codeReader as any;
        readerConfig.timeBetweenDecodingAttempts = 350; 
        readerConfig.delayBetweenScanAttempts = 350;

        const hints = new Map();
        const formats = [
          BarcodeFormat.EAN_13, 
          BarcodeFormat.EAN_8, 
          BarcodeFormat.CODE_128, 
          BarcodeFormat.QR_CODE,
          BarcodeFormat.UPC_A
        ];
        hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
        this.codeReader.setHints(hints);

        this.codeReader.decodeFromVideoDevice(
          selectedDeviceId, 
          videoElement, 
          (result, err, controls) => {
            this.scanControls = controls;
            
            if (result && this.isScanningLive) {
              // Evitamos dobles lecturas instantáneas apagando la bandera de inmediato
              this.isScanningLive = false;
              
              const text = result.getText();
              
              // Actualizamos el formulario y forzamos el render
              this.identityForm.get(this.currentScanTarget)?.setValue(text);
              this.identityForm.get(this.currentScanTarget)?.markAsDirty();
              
              this.toast.success(`Código detectado: ${text}`);
              this.stopBarcodeScanner();
            }

            // Filtramos la basura de la consola: solo imprimimos errores reales, no los de "buscando..."
            if (err && !(err.name === 'NotFoundException' || err.name === 'FormatException' || err.name === 'ChecksumException')) {
               console.warn('Error del escáner:', err);
            }
          }
        );
      } catch (error) {
        console.error(error);
        this.toast.error('No se pudo acceder a la cámara. Revisa los permisos.');
        this.stopBarcodeScanner();
      }
    }, 50); 
  }

  // Detiene el escáner de la cámara y oculta el visor.
  stopBarcodeScanner(): void {
    if (this.scanControls) {
      try { this.scanControls.stop(); } catch { /* ignorar si ya estaba detenido */ }
      this.scanControls = null;
    }
    try { (this.codeReader as any).reset(); } catch {}
    
    this.isScanningLive = false;
    this.currentScanTarget = '';
    this.cdr.markForCheck();
  }

  get missingSerialsCount(): number {
    const totalStock = Number(this.logisticsForm.get('stock')?.value) || 0;
    const expectedAdditionalCount = Math.max(0, totalStock - 1);
    
    if (this.extraSerialNumbers.length !== expectedAdditionalCount) {
      if (this.extraSerialNumbers.length < expectedAdditionalCount) {
        while (this.extraSerialNumbers.length < expectedAdditionalCount) {
          this.extraSerialNumbers.push('');
        }
      } else {
        this.extraSerialNumbers = this.extraSerialNumbers.slice(0, expectedAdditionalCount);
      }
    }

    const filledCount = this.extraSerialNumbers.filter(val => val && val.trim().length > 0).length;
    return Math.max(0, expectedAdditionalCount - filledCount);
  }

  openMultiScannerModal(): void {
    const totalStock = Number(this.logisticsForm.get('stock')?.value) || 0;
    this.totalExpectedSerials = totalStock;

    if (totalStock <= 1) {
      this.toast.warning('El stock total debe ser mayor a 1 para usar el ingreso masivo.');
      return;
    }

    const expectedAdditionalCount = Math.max(0, totalStock - 1);
    // Clonamos extraSerialNumbers al borrador para no alterar los datos reales hasta guardar
    this.draftExtraSerialNumbers = Array.from(
      { length: expectedAdditionalCount },
      (_, i) => this.extraSerialNumbers[i] || ''
    );

    this.isCameraActive = false;
    this.isContinuousScanMode = false;
    this.isMultiScanning = true;
    this.cdr.detectChanges();

    setTimeout(() => {
      const dialogElement = this.multiScannerModal?.nativeElement;
      if (dialogElement && typeof dialogElement.showModal === 'function' && !dialogElement.open) {
        dialogElement.showModal();
      }
    }, 50);
  }

  openSingleEntryCamera(idx: number): void {
    this.activeTargetEntryIdx = idx;
    this.activeTargetEntryLabel = `Serie / IMEI ${idx + 2}`;
    this.isContinuousScanMode = false;
    this.isCameraActive = true;
    this.cdr.detectChanges();
    this.startContinuousScanner();
  }

  toggleCameraMode(): void {
    this.isCameraActive = !this.isCameraActive;
    this.isContinuousScanMode = this.isCameraActive;

    if (this.isCameraActive) {
      const firstEmpty = this.draftExtraSerialNumbers.findIndex(val => !val || val.trim() === '');
      this.activeTargetEntryIdx = firstEmpty !== -1 ? firstEmpty : 0;
      this.activeTargetEntryLabel = `Serie / IMEI ${this.activeTargetEntryIdx + 2}`;
      this.startContinuousScanner();
    } else {
      if (this.multiScanControls) {
        try { this.multiScanControls.stop(); } catch {}
        this.multiScanControls = null;
      }
    }
    this.cdr.markForCheck();
  }

  private async startContinuousScanner(): Promise<void> {
    setTimeout(async () => {
      const videoElement = document.getElementById('multi-video') as HTMLVideoElement;
      if (!videoElement) return;

      try {
        const videoInputDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (videoInputDevices.length === 0) throw new Error('No cámaras');

        let selectedDeviceId = videoInputDevices[0].deviceId;
        const backCamera = videoInputDevices.find((d: any) => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('trasera'));
        if (backCamera) selectedDeviceId = backCamera.deviceId;

        const readerConfig = this.codeReader as any;
        readerConfig.timeBetweenDecodingAttempts = 600;
        readerConfig.delayBetweenScanAttempts = 600;

        let lastScannedCode = '';

        this.codeReader.decodeFromVideoDevice(selectedDeviceId, videoElement, (result, err, controls) => {
          this.multiScanControls = controls;

          if (result && this.isMultiScanning && this.isCameraActive) {
            const text = result.getText().trim();
            if (!text || text === lastScannedCode) return;

            // Validar duplicado antes de insertar (incluyendo la serie 1)
            const normalized = text.toLocaleUpperCase('es-PE');
            const firstSerial = String(this.identityForm.get('serialNumber')?.value ?? '').trim().toLocaleUpperCase('es-PE');
            const isDuplicate =
              (firstSerial && firstSerial === normalized) ||
              this.draftExtraSerialNumbers.some((val, i) =>
                (!this.isContinuousScanMode ? i !== this.activeTargetEntryIdx : true) &&
                String(val ?? '').trim().toLocaleUpperCase('es-PE') === normalized
              );

            if (isDuplicate) {
              lastScannedCode = text;
              this.toast.warning(`Atención: la serie ${text} ya está registrada.`);
              return;
            }

            lastScannedCode = text;

            // CASO A: Escaneo individual
            if (!this.isContinuousScanMode) {
              if (this.activeTargetEntryIdx !== -1) {
                this.draftExtraSerialNumbers[this.activeTargetEntryIdx] = text;
                this.cdr.detectChanges();

                this.toast.success(`¡${this.activeTargetEntryLabel} registrada: ${text}!`);
                this.isCameraActive = false;
                if (this.multiScanControls) {
                  try { this.multiScanControls.stop(); } catch {}
                  this.multiScanControls = null;
                }
                this.cdr.markForCheck();
                return;
              }
            }
            // CASO B: Escaneo masivo continuo
            else {
              const targetIdx = this.draftExtraSerialNumbers.findIndex(val => !val || val.trim() === '');
              if (targetIdx !== -1) {
                this.draftExtraSerialNumbers[targetIdx] = text;
                this.cdr.detectChanges();

                this.toast.success(`¡Serie ${targetIdx + 2} agregada: ${text}!`);

                if (this.draftPendingSerialsCount <= 0) {
                  this.toast.success('Todas las series escaneadas. Pulsa "Guardar y Cerrar" para confirmar.');
                  this.isCameraActive = false;
                  if (this.multiScanControls) {
                    try { this.multiScanControls.stop(); } catch {}
                    this.multiScanControls = null;
                  }
                  this.cdr.markForCheck();
                } else {
                  const nextEmpty = this.draftExtraSerialNumbers.findIndex(val => !val || val.trim() === '');
                  if (nextEmpty !== -1) {
                    this.activeTargetEntryIdx = nextEmpty;
                    this.activeTargetEntryLabel = `Serie / IMEI ${nextEmpty + 2}`;
                  }
                }
              }
            }
          }

          if (err) {
            const errName = err.name || '';
            const isIgnorable = errName === 'NotFoundException' || errName === 'FormatException' || errName === 'ChecksumException';
            if (!isIgnorable) console.warn('Advertencia del escáner:', err);
          }
        });
      } catch (error) {
        console.error(error);
        this.toast.error('Error al acceder a la cámara.');
      }
    }, 50);
  }

  closeMultiScannerModal(saved = false): void {
    if (this.isClosingMultiScanner) return;

    if (!saved) {
      this.draftExtraSerialNumbers = [];
    }

    if (this.multiScanControls) {
      try { this.multiScanControls.stop(); } catch {}
      this.multiScanControls = null;
    }
    try { (this.codeReader as any).reset(); } catch {}

    const dialogElement = this.multiScannerModal?.nativeElement;
    if (dialogElement && dialogElement.open) {
      this.isClosingMultiScanner = true;
      this.cdr.markForCheck();

      setTimeout(() => {
        dialogElement.close();
        this.isClosingMultiScanner = false;
        this.isMultiScanning = false;
        this.isCameraActive = false;
        this.cdr.markForCheck();
      }, 190);
    } else {
      this.isMultiScanning = false;
      this.isCameraActive = false;
      this.cdr.markForCheck();
    }
  }

  onMultiScannerNativeClose(): void {
    if (this.multiScanControls) {
      try { this.multiScanControls.stop(); } catch {}
      this.multiScanControls = null;
    }
    try { (this.codeReader as any).reset(); } catch {}
    this.isClosingMultiScanner = false;
    this.isMultiScanning = false;
    this.isCameraActive = false;
    this.cdr.markForCheck();
  }

  get draftPendingSerialsCount(): number {
    const totalStock = Number(this.logisticsForm.get('stock')?.value) || 0;
    const expectedAdditionalCount = Math.max(0, totalStock - 1);
    const filledCount = this.draftExtraSerialNumbers
      .slice(0, expectedAdditionalCount)
      .filter(val => val && val.trim().length > 0).length;
    return Math.max(0, expectedAdditionalCount - filledCount);
  }

  // Actualiza el borrador al escribir manualmente
  setDraftSerial(index: number, event: Event): void {
    this.draftExtraSerialNumbers[index] = (event.target as HTMLInputElement).value;
    this.cdr.markForCheck();
  }

  isDraftSerialDuplicate(index: number): boolean {
    const current = String(this.draftExtraSerialNumbers[index] ?? '').trim().toLocaleUpperCase('es-PE');
    if (!current) return false;

    const firstSerial = String(this.identityForm.get('serialNumber')?.value ?? '').trim().toLocaleUpperCase('es-PE');
    if (firstSerial && current === firstSerial) return true;

    return this.draftExtraSerialNumbers.some((val, i) =>
      i !== index && String(val ?? '').trim().toLocaleUpperCase('es-PE') === current
    );
  }

  private hasDraftDuplicates(): boolean {
    const seen = new Set<string>();
    const firstSerial = String(this.identityForm.get('serialNumber')?.value ?? '').trim().toLocaleUpperCase('es-PE');
    if (firstSerial) seen.add(firstSerial);

    for (const val of this.draftExtraSerialNumbers) {
      const normalized = String(val ?? '').trim().toLocaleUpperCase('es-PE');
      if (!normalized) continue;
      if (seen.has(normalized)) return true;
      seen.add(normalized);
    }
    return false;
  }

  saveAndCloseMultiScannerModal(): void {
    if (this.hasDraftDuplicates()) {
      this.toast.warning('Atención: hay series repetidas (marcadas en rojo). Revisa y corrígelas antes de guardar.');
      return;
    }

    // Confirmamos el borrador en el arreglo real
    this.extraSerialNumbers = this.draftExtraSerialNumbers.map(v => String(v ?? '').trim());

    const pending = this.draftPendingSerialsCount;
    if (pending === 0) {
      this.toast.success('Se guardaron todas las series correctamente.');
    } else {
      const savedCount = this.extraSerialNumbers.filter(v => v.length > 0).length;
      this.toast.warning(
        `Atención: se guardaron ${savedCount} ${savedCount === 1 ? 'serie' : 'series'}, pero debes completar ${pending} más.`
      );
    }

    this.closeMultiScannerModal(true);
  }
}