
import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { UiSelectComponent, UiSelectOption } from '../../../shared/ui/components/ui-select/ui-select.component';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ToastService } from '../../../shared/toast/toast.service';
import { Subscription, timeout } from 'rxjs';

import { ArticleService } from '../../../core/services/articles';
import { Article } from '../../../core/models/article.model';
import {
  SerialUnitsService,
  SerialUnit
} from '../../../core/services/serial-units';
import { SalesService } from '../../../core/services/sales';
import { CustomerService } from '../../../core/services/customers';
import { CUSTOMER_TYPE_OPTIONS, Customer } from '../../../core/models/customer.model';
import { CustomerBenefit, CustomerTypeDiscount } from '../../../core/models/customer-benefit.model';
import { ExternalConsultasService } from '../../../core/services/external-consultas';
import { CompanySettingsService } from '../../../core/services/company-settings';
import { createQrSvgDataUrl } from '../../../shared/utils/qr-code';
import {
  InventoryDialogMotionDirective
} from '../../../shared/ui/directives/inv-dialog-motion.directive';
import { UiButtonDirective } from '../../../shared/ui/directives/ui-button.directive';
import { UiControlDirective } from '../../../shared/ui/directives/ui-control.directive';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';
import { SerialUnitPickerDialogComponent } from '../../../shared/serial-unit-picker-dialog/serial-unit-picker-dialog';
import { SaleInfoDialogComponent } from '../sale-info-dialog/sale-info-dialog';
import { ModalShellComponent } from '../../../shared/ui/components/modal-shell/modal-shell.component';
import type { ModalActionId, ModalFooterAction, ModalSection } from '../../../shared/ui/models/modal-standard.model';

@Component({
  selector: 'app-quick-sale-form',
  standalone: true,
  imports: [UiSelectComponent, 
    CommonModule,
    ReactiveFormsModule,
    MatIconModule,
    MatSelectModule,
    MatInputModule,
    MatTooltipModule,
    InventoryDialogMotionDirective,
    UiButtonDirective,
    UiControlDirective,
    ModalShellComponent
  ],
  templateUrl: './quick-sale-form.html',
  styleUrl: './quick-sale-form.scss'
})
export class QuickSaleFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly articlesApi = inject(ArticleService);
  private readonly serialsApi = inject(SerialUnitsService);
  private readonly salesApi = inject(SalesService);
  private readonly customersApi = inject(CustomerService);
  private readonly sunatApi = inject(ExternalConsultasService);
  private readonly companySettingsApi = inject(CompanySettingsService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly modalStandards = inject(ModalStandardService);

  readonly dialogRef = inject(MatDialogRef<QuickSaleFormComponent>);

  articles: Article[] = [];
  customers: Customer[] = [];
  customerBenefits: CustomerBenefit[] = [];
  customerTypeDiscounts: CustomerTypeDiscount[] = [];
  customersLoading = false;
  customerBenefitsLoading = false;
  customerLookupError = '';
  private customerRequest?: Subscription;
  private benefitsRequest?: Subscription;
  step = 1;
  submitting = false;

  walletQrDataUrl = '';
  walletQrLoading = false;
  walletQrError = '';
  walletQrUnavailable = false;
  private walletQrLoaded = false;
  private walletQrRequest?: Subscription;

  availableSerials: SerialUnit[] = [];
  selectedSerialIds: number[] = [];
  serialError = '';
  serialUnitsLoading = false;

  // Consulta optativa de identidad: no crea automáticamente un cliente.
  documentType: 'RUC' | 'DNI' = 'RUC';
  readonly igvRate = 18;
  readonly cpeOptions: UiSelectOption[] = [
    { value: '03', label: 'Boleta de venta' },
    { value: '01', label: 'Factura' }
  ];
  rucQuery = '';
  dniQuery = '';
  loadingRuc = false;
  sunatError = '';
  buyerIdentityLookupCompleted = false;
  private rucRequest?: Subscription;

  get documentLength(): number { return this.documentType === 'DNI' ? 8 : 11; }
  get documentQuery(): string { return this.documentType === 'DNI' ? this.dniQuery : this.rucQuery; }

  get customerSelectOptions(): UiSelectOption[] {
    return [
      { value: 0, label: this.buyerIdentityLookupCompleted ? 'Nombre / razón social' : 'Cliente registrado' },
      ...this.customers.map(customer => ({
        value: customer.id,
        label: customer.name
      }))
    ];
  }

  private setDocumentQuery(value: string): void {
    if (this.documentType === 'DNI') this.dniQuery = value;
    else this.rucQuery = value;
  }

  setDocumentType(type: 'RUC' | 'DNI'): void {
    if (type === 'DNI' && this.form.controls.cpeType.value === '01') return;
    if (this.documentType === type) return;
    this.documentType = type;
    this.rucRequest?.unsubscribe();
    this.loadingRuc = false;
    this.sunatError = '';
    this.buyerIdentityLookupCompleted = false;
    this.cdr.markForCheck();
  }

  readonly paymentMethods = [
    'Efectivo',
    'Tarjeta',
    'Billetera digital',
    'Transferencia',
    'Cuotas'
  ];

  readonly wallets = ['Yape', 'Plin', 'Bim'];
  readonly installmentFrequencies = ['Diario', 'Semanal', 'Mensual'];

  readonly form = this.fb.group({
    articleId: [null as number | null, Validators.required],
    quantity: [1, [Validators.required, Validators.min(0.01)]],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
    cpeType: ['03', Validators.required],
    customerName: ['Público general'],
    customerId: [0 as number | null],
    customerBenefitId: [null as number | null],
    paymentMethod: ['Efectivo', Validators.required],
    notes: [''],
    walletProvider: [''],
    installmentFrequency: ['Mensual'],
    installmentCount: [3],
    downPayment: [0],
  });

  get chosen(): Article | undefined {
    return this.articles.find(
      a => a.id === Number(this.form.controls.articleId.value)
    );
  }

  get isSerialized(): boolean {
    const a = this.chosen;

    return !!a && (
      Number(a.tracking) === 1 ||
      /^(serialized|serializado|1)$/i.test(String(a.trackingMode ?? ''))
    );
  }

  get canAdvanceArticle(): boolean {
    const amount = Number(this.form.controls.quantity.value);

    return !!this.chosen &&
      amount > 0 &&
      amount <= Number(this.chosen.stock) &&
      (
        !this.isSerialized ||
        (
          Number.isInteger(amount) &&
          this.selectedSerialIds.length === amount
        )
      ) &&
      Number(this.form.controls.unitPrice.value) >= 0;
  }

  get selectedCustomer(): Customer | undefined {
    const id = this.form.controls.customerId.value;
    return id ? this.customers.find(customer => customer.id === Number(id)) : undefined;
  }

  get selectedBenefit(): CustomerBenefit | undefined {
    const id = this.form.controls.customerBenefitId.value;
    return id ? this.customerBenefits.find(benefit => benefit.id === Number(id)) : undefined;
  }

  get selectedBenefitIsMonetary(): boolean {
    return ['percentage_discount', 'fixed_discount', 'preferential_price']
      .includes(this.selectedBenefit?.benefitType || '');
  }

  get selectedCustomerTypeDiscount(): CustomerTypeDiscount | undefined {
    const customer = this.selectedCustomer;
    if (!customer) return undefined;
    const today = new Date();
    const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
      .toISOString().slice(0, 10);
    return this.customerTypeDiscounts.find(rule =>
      rule.customerType === customer.customerType &&
      rule.isActive && rule.discountPercentage > 0 &&
      (!rule.validFrom || rule.validFrom <= localToday) &&
      (!rule.validUntil || rule.validUntil >= localToday)
    );
  }

  get benefitDiscountAmount(): number {
    const benefit = this.selectedBenefit;
    const quantity = Number(this.form.controls.quantity.value);
    const unitPrice = Number(this.form.controls.unitPrice.value);
    const subtotal = quantity * unitPrice;
    if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;

    if (!benefit) {
      const automatic = this.selectedCustomerTypeDiscount;
      if (!automatic) return 0;
      return Math.round(subtotal * automatic.discountPercentage) / 100;
    }

    if (!this.selectedBenefitIsMonetary || benefit.value == null) return 0;
    let discount = 0;
    if (benefit.benefitType === 'percentage_discount') discount = subtotal * benefit.value / 100;
    if (benefit.benefitType === 'fixed_discount') discount = Math.min(subtotal, benefit.value);
    if (benefit.benefitType === 'preferential_price' && benefit.value <= unitPrice)
      discount = quantity * (unitPrice - benefit.value);
    return Math.round(Math.max(0, discount) * 100) / 100;
  }

  get benefitValidationMessage(): string {
    const benefit = this.selectedBenefit;
    const unitPrice = Number(this.form.controls.unitPrice.value);
    const subtotal = Number(this.form.controls.quantity.value) * unitPrice;
    const quantity = Number(this.form.controls.quantity.value);
    const rules = benefit?.rules;
    const customer = this.selectedCustomer;
    const article = this.chosen;

    if (benefit?.benefitType === 'preferential_price' && Number(benefit.value) > unitPrice)
      return 'El precio preferencial supera el precio unitario de este artículo.';
    if (!rules) return '';
    if (rules.minimumPurchaseAmount != null && subtotal < rules.minimumPurchaseAmount)
      return 'Este beneficio requiere una compra mínima de S/ ' + rules.minimumPurchaseAmount.toFixed(2) + '.';
    if (rules.minimumQuantity != null && quantity < rules.minimumQuantity)
      return 'Este beneficio requiere una cantidad mínima de ' + rules.minimumQuantity + '.';
    if (rules.customerTypes?.length && customer && !rules.customerTypes.includes(customer.customerType))
      return 'Este beneficio no corresponde al tipo de cliente seleccionado.';
    if (rules.articleIds?.length && (!article || !rules.articleIds.includes(article.id)))
      return 'Este beneficio no aplica al artículo seleccionado.';
    if (rules.categoryIds?.length && (!article || !rules.categoryIds.includes(article.categoryId)))
      return 'Este beneficio no aplica a la categoría del artículo seleccionado.';
    if (rules.brandIds?.length && (!article?.brandId || !rules.brandIds.includes(article.brandId)))
      return 'Este beneficio no aplica a la marca del artículo seleccionado.';
    return '';
  }


  get selectedBenefitRuleSummary(): string {
    const rules = this.selectedBenefit?.rules;
    if (!rules) return '';
    const parts: string[] = [];
    if (rules.minimumPurchaseAmount != null) parts.push('Compra mínima S/ ' + rules.minimumPurchaseAmount.toFixed(2));
    if (rules.minimumQuantity != null) parts.push('Cantidad mínima ' + rules.minimumQuantity);
    if (rules.customerTypes?.length) {
      const labels = rules.customerTypes.map(value =>
        CUSTOMER_TYPE_OPTIONS.find(option => option.value === value)?.label || value);
      parts.push('Tipos: ' + labels.join(', '));
    }
    if (rules.articleIds?.length) parts.push(rules.articleIds.length + ' artículo(s) específico(s)');
    if (rules.categoryIds?.length) parts.push(rules.categoryIds.length + ' categoría(s)');
    if (rules.brandIds?.length) parts.push(rules.brandIds.length + ' marca(s)');
    if (rules.paymentMethods?.length) parts.push('Pago: ' + rules.paymentMethods.join(', '));
    return parts.join(' · ');
  }

  get benefitPaymentValidationMessage(): string {
    const methods = this.selectedBenefit?.rules?.paymentMethods || [];
    return methods.length > 0 && !methods.includes(this.effectivePaymentMethod)
      ? 'Este beneficio requiere uno de estos medios de pago: ' + methods.join(', ') + '.'
      : '';
  }

  get cpeIdentityError(): string {
    if (!this.form.controls.cpeType.value) return 'Selecciona boleta o factura.';
    if (this.form.controls.cpeType.value === '01' &&
      (this.documentType !== 'RUC' || !/^[0-9]{11}$/.test(this.documentQuery) ||
       !this.form.controls.customerName.value?.trim() ||
       this.form.controls.customerName.value.trim().toLocaleLowerCase('es') === 'público general' ||
       (!!this.selectedCustomer?.documentNumber &&
        this.selectedCustomer.documentNumber.trim() !== this.documentQuery)))
      return 'Para emitir factura, ingresa un RUC de 11 dígitos y la razón social.';
    return '';
  }

  get canAdvanceCustomer(): boolean {
    return !!this.form.controls.customerName.value?.trim() && !this.customerBenefitsLoading &&
      !this.benefitValidationMessage && !this.cpeIdentityError;
  }
  
  get canSubmit(): boolean {
    return !this.submitting &&
      this.form.valid &&
      this.canAdvanceArticle &&
      this.canAdvanceCustomer &&
      this.paymentConfigurationValid;
  }

  get modalSections(): ModalSection[] {
    return [
      { id: 'articles', label: 'Artículos', completed: this.step > 1 && this.canAdvanceArticle },
      { id: 'customer', label: 'Comprador', completed: this.step > 2 && this.canAdvanceCustomer, disabled: this.submitting || !this.canAdvanceArticle },
      { id: 'payment', label: 'Pago', disabled: this.submitting || !this.canAdvanceArticle || !this.canAdvanceCustomer }
    ];
  }

  get modalFooterActions(): ModalFooterAction[] {
    const actions: ModalFooterAction[] = [];
    if (this.step > 1) actions.push({ id: 'previous', label: 'Anterior', tone: 'secondary', icon: 'arrow_back', order: 0 });
    actions.push({ id: 'cancel', label: 'Cancelar', tone: 'secondary', order: 1, disabled: this.submitting });
    if (this.step < 3) {
      actions.push({
        id: 'next',
        label: this.step === 1 ? 'Siguiente: Comprador' : 'Siguiente: Pago',
        tone: 'primary',
        icon: 'arrow_forward',
        order: 2,
        disabled: this.submitting
      });
    } else {
      actions.push({
        id: 'primary',
        label: 'Confirmar venta',
        tone: 'primary',
        icon: 'save',
        order: 2,
        disabled: this.submitting
      });
    }
    return actions;
  }

  handleModalAction(action: ModalActionId): void {
    switch (action) {
      case 'previous':
        this.goStep(this.step - 1);
        break;
      case 'cancel':
      case 'close':
        this.close();
        break;
      case 'next':
        this.goStep(this.step + 1);
        break;
      case 'primary':
        this.onSubmit();
        break;
    }
  }

  close(): void {
    if (!this.submitting) this.dialogRef.close();
  }

  get subtotal(): number {
    return Number(this.form.controls.quantity.value) *
      Number(this.form.controls.unitPrice.value);
  }

  get taxableBase(): number {
    return Math.max(0, Math.round((this.subtotal - this.benefitDiscountAmount) * 100) / 100);
  }

  get igvAmount(): number {
    return Math.round(this.taxableBase * this.igvRate) / 100;
  }

  get total(): number {
    return Math.round((this.taxableBase + this.igvAmount) * 100) / 100;
  }

  get trackingLabel(): string {
    const article = this.chosen;
    if (!article) return '—';
    if (this.isSerialized) return 'Serializado';

    const mode = Number(article.tracking);

    return mode === 2 ||
      /^(a granel|bulk|2)$/i.test(String(article.trackingMode ?? ''))
      ? 'A granel'
      : 'Estándar';
  }

  get selectedPaymentMethod(): string {
    return this.form.controls.paymentMethod.value || 'Efectivo';
  }

  get isDigitalWallet(): boolean {
    return this.selectedPaymentMethod === 'Billetera digital';
  }

  get selectedWalletProvider(): string {
    return this.form.controls.walletProvider.value || '';
  }

  private loadWalletQr(): void {
    if (!this.isDigitalWallet || !this.wallets.includes(this.selectedWalletProvider) ||
        this.walletQrLoaded || this.walletQrLoading) return;

    this.walletQrLoading = true;
    this.walletQrError = '';
    this.walletQrUnavailable = false;
    this.walletQrRequest?.unsubscribe();
    this.walletQrRequest = this.companySettingsApi.getWalletQr().pipe(timeout(15000)).subscribe({
      next: result => {
        this.walletQrLoading = false;
        this.walletQrLoaded = true;
        const content = result.qrBilletera?.trim() || '';
        if (!content) {
          this.walletQrUnavailable = true;
        } else {
          try {
            this.walletQrDataUrl = createQrSvgDataUrl(content);
          } catch (error) {
            this.walletQrError = error instanceof Error
              ? error.message
              : 'No se pudo generar el QR configurado por la empresa.';
            this.toast.warning(this.walletQrError, 'QR de pago');
          }
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.walletQrLoading = false;
        this.walletQrError = 'No se pudo cargar el QR de la empresa. Puedes reintentar o continuar con la verificación manual del pago.';
        this.toast.warning(this.walletQrError, 'QR de pago');
        this.cdr.markForCheck();
      }
    });
  }

  retryWalletQr(): void {
    if (this.walletQrLoading) return;
    this.walletQrLoaded = false;
    this.walletQrDataUrl = '';
    this.walletQrError = '';
    this.walletQrUnavailable = false;
    this.loadWalletQr();
  }

  get isInstallmentSale(): boolean {
    return this.selectedPaymentMethod === 'Cuotas';
  }

  get effectivePaymentMethod(): string {
    return this.isDigitalWallet
      ? this.form.controls.walletProvider.value || ''
      : this.selectedPaymentMethod;
  }

  onPaymentTypeChanged(): void {
    this.form.controls.walletProvider.setValue('');

    if (!this.isInstallmentSale) {
      this.form.controls.installmentFrequency.setValue('Mensual');
      this.form.controls.installmentCount.setValue(3);
      this.form.controls.downPayment.setValue(0);
    }
  }

  get installmentCount(): number {
    return Number(this.form.controls.installmentCount.value);
  }

  get downPayment(): number {
    return Number(this.form.controls.downPayment.value);
  }

  get financedAmount(): number {
    return Math.max(
      0,
      (Math.round(this.total * 100) -
        Math.round(this.downPayment * 100)) / 100
    );
  }

  get paymentConfigurationValid(): boolean {
    if (this.benefitPaymentValidationMessage) return false;
    if (this.isDigitalWallet) {
      return this.wallets.includes(
        this.form.controls.walletProvider.value || ''
      );
    }

    if (!this.isInstallmentSale) return true;

    const count = this.installmentCount;
    const advance = this.downPayment;
    const customer = (
      this.form.controls.customerName.value || ''
    ).trim();

    return Number.isInteger(count) &&
      count >= 2 &&
      count <= 120 &&
      Number.isFinite(advance) &&
      advance >= 0 &&
      Math.round(advance * 100) === advance * 100 &&
      advance < this.total &&
      Math.round(this.financedAmount * 100) >= count &&
      ['Diario', 'Semanal', 'Mensual'].includes(
        this.form.controls.installmentFrequency.value || ''
      ) &&
      !!customer &&
      customer.toLocaleLowerCase('es') !== 'público general';
  }

  get installmentSchedule(): Array<{
    number: number;
    date: Date;
    amount: number;
  }> {
    if (!this.isInstallmentSale) return [];

    const count = this.installmentCount;
    const totalCents = Math.round(this.financedAmount * 100);

    if (
      !Number.isInteger(count) ||
      count < 2 ||
      count > 120 ||
      totalCents < count
    ) return [];

    const frequency =
      this.form.controls.installmentFrequency.value;

    const baseCents = Math.floor(totalCents / count);
    const remainder = totalCents % count;
    const initialDate = new Date();
    initialDate.setHours(12, 0, 0, 0);

    return Array.from({ length: count }, (_, index) => {
      const installmentNumber = index + 1;
      let date: Date;

      if (frequency === 'Mensual') {
        const year = initialDate.getFullYear();
        const month = initialDate.getMonth() + installmentNumber;
        const lastDay = new Date(year, month + 1, 0).getDate();

        date = new Date(
          year,
          month,
          Math.min(initialDate.getDate(), lastDay),
          12
        );
      } else {
        date = new Date(initialDate);

        date.setDate(
          date.getDate() +
          installmentNumber * (frequency === 'Semanal' ? 7 : 1)
        );
      }

      const cents = baseCents + (index < remainder ? 1 : 0);

      return {
        number: installmentNumber,
        date,
        amount: cents / 100
      };
    });
  }

  get creditBuyerMissing(): boolean {
    const customer = (
      this.form.controls.customerName.value || ''
    ).trim().toLocaleLowerCase('es');

    return !customer || customer === 'público general';
  }

  openInstallmentSchedule(): void {
    const schedule = this.installmentSchedule;
    if (!schedule.length) return;
    this.modalStandards.open(SaleInfoDialogComponent, 'subInfo', {
      width: 'min(620px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 28px)',
      autoFocus: false,
      data: {
        kind: 'schedule',
        title: 'Cronograma proyectado',
        schedule,
        installmentFrequency: this.form.controls.installmentFrequency.value || 'Mensual',
        installmentCount: this.installmentCount,
        financedAmount: this.financedAmount
      }
    });
  }

  openSaleSummary(): void {
    this.modalStandards.open(SaleInfoDialogComponent, 'subInfo', {
      width: 'min(620px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 28px)',
      autoFocus: false,
      data: {
        kind: 'summary',
        title: 'Resumen de la venta',
        articleName: this.chosen?.name || '—',
        buyerName: this.form.controls.customerName.value || '—',
        buyerDocumentType: this.documentQuery ? this.documentType : '',
        buyerDocumentNumber: this.documentQuery,
        quantity: Number(this.form.controls.quantity.value),
        unitPrice: Number(this.form.controls.unitPrice.value),
        taxableBase: this.taxableBase,
        igvAmount: this.igvAmount,
        cpeType: this.form.controls.cpeType.value || '',
        total: this.total,
        paymentMethod: this.selectedPaymentMethod,
        walletProvider: this.form.controls.walletProvider.value || '',
        installmentFrequency: this.form.controls.installmentFrequency.value || 'Mensual',
        installmentCount: this.installmentCount,
        downPayment: this.downPayment,
        financedAmount: this.financedAmount
      }
    });
  }

  ngOnInit(): void {
    this.form.controls.walletProvider.valueChanges.subscribe(() => this.loadWalletQr());

    this.customersApi.getCustomerTypeDiscounts().subscribe({
      next: rows => {
        this.customerTypeDiscounts = rows || [];
        this.cdr.markForCheck();
      },
      error: () => {
        this.customerTypeDiscounts = [];
        this.cdr.markForCheck();
      }
    });

    this.customersLoading = true;
    this.customerRequest = this.customersApi.getCustomers().subscribe({
      next: rows => {
        this.customers = (rows || []).filter(customer => customer.isActive);
        this.customersLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.customersLoading = false;
        this.customerLookupError = 'No tienes acceso al directorio de clientes. Puedes continuar con un comprador manual.';
        this.toast.warning(this.customerLookupError, 'Directorio de clientes');
        this.cdr.markForCheck();
      }
    });

    this.articlesApi.getArticles().subscribe({
      next: articles => {
        this.articles = articles.filter(
          x => x.isActive && x.stock > 0
        );
        this.cdr.markForCheck();
      },
      error: () => {
        this.toast.error('No se pudieron cargar los artículos.');
        this.cdr.markForCheck();
      }
    });

    this.form.controls.articleId.valueChanges.subscribe(id => {
      const article = this.articles.find(
        x => x.id === Number(id)
      );

      this.form.controls.unitPrice.setValue(
        Number(article?.salePrice ?? 0)
      );

      this.selectedSerialIds = [];
      this.availableSerials = [];
      this.serialError = '';
      this.serialUnitsLoading = false;

      if (
        article &&
        (
          Number(article.tracking) === 1 ||
          /^(serialized|serializado|1)$/i.test(
            String(article.trackingMode ?? '')
          )
        )
      ) {
        this.serialUnitsLoading = true;
        this.serialsApi.available(article.id).subscribe({
          next: rows => {
            if (Number(this.form.controls.articleId.value) === article.id) {
              this.serialUnitsLoading = false;
              this.availableSerials = rows;
              this.cdr.markForCheck();
            }
          },
          error: () => {
            if (Number(this.form.controls.articleId.value) === article.id) {
              this.serialUnitsLoading = false;
              this.serialError = 'No se pudieron cargar las unidades disponibles.';
              this.toast.error(this.serialError, 'Unidades serializadas');
              this.cdr.markForCheck();
            }
          }
        });
      }
    });
  }

  onCustomerSelected(): void {
    const customer = this.selectedCustomer;
    this.form.controls.customerBenefitId.setValue(null);
    this.customerBenefits = [];
    this.customerLookupError = '';
    if (!customer) {
      this.customerBenefitsLoading = false;
      if (!this.documentQuery) this.form.controls.customerName.setValue('Público general');
      return;
    }
    this.buyerIdentityLookupCompleted = false;
    this.form.controls.customerName.setValue(customer.name);
    const customerDocument = customer.documentNumber?.trim() || '';
    this.documentType = this.form.controls.cpeType.value === '01' || customerDocument.length === 11 ? 'RUC' : 'DNI';
    this.setDocumentQuery(customerDocument);
    this.customerBenefitsLoading = true;
    this.benefitsRequest?.unsubscribe();
    this.benefitsRequest = this.customersApi.getBenefits(customer.id).subscribe({
      next: benefits => {
        const today = new Date();
        const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
          .toISOString().slice(0, 10);
        this.customerBenefits = (benefits || []).filter(benefit =>
          benefit.isActive &&
          (!benefit.validFrom || benefit.validFrom <= localToday) &&
          (!benefit.validUntil || benefit.validUntil >= localToday)
        );
        this.customerBenefitsLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.customerBenefitsLoading = false;
        this.customerLookupError = 'No se pudieron consultar los beneficios del cliente.';
        this.toast.error(this.customerLookupError, 'Beneficios del cliente');
        this.cdr.markForCheck();
      }
    });
  }

  onManualBuyerNameInput(): void {
    if (this.form.controls.customerId.value) return;
    this.form.controls.customerBenefitId.setValue(null);
  }

  private setBuyerNameFromLookup(name: string): void {
    this.benefitsRequest?.unsubscribe();
    this.customerBenefitsLoading = false;
    this.customerLookupError = '';
    this.form.controls.customerId.setValue(0);
    this.form.controls.customerBenefitId.setValue(null);
    this.customerBenefits = [];
    this.customerBenefitsLoading = false;
    this.form.controls.customerName.setValue(name);
    this.buyerIdentityLookupCompleted = true;
  }

  onCpeTypeChanged(value: string): void {
    if (value === '01' && this.documentType !== 'RUC') this.setDocumentType('RUC');
    this.cdr.markForCheck();
  }

  // Navegación: la directiva anima la nueva altura.
  goStep(next: number): void {
    if (
      this.submitting ||
      next < 1 ||
      next > 3 ||
      next === this.step
    ) return;

    if (next > 1 && !this.canAdvanceArticle) {
      this.toast.warning('Selecciona un artículo y completa la cantidad y el precio antes de continuar.');
      return;
    }
    if (next > 2 && !this.canAdvanceCustomer) {
      const message = this.benefitValidationMessage ||
        (this.customerBenefitsLoading
          ? 'Espera a que termine la consulta de beneficios del comprador.'
          : 'Identifica al comprador antes de continuar.');
      this.toast.warning(message);
      return;
    }

    this.step = next;
    this.cdr.markForCheck();
  }

  selectedSerial(id: number): boolean {
    return this.selectedSerialIds.includes(id);
  }

  toggleSerial(id: number, checked: boolean): void {
    this.selectedSerialIds = checked
      ? [...this.selectedSerialIds, id]
      : this.selectedSerialIds.filter(x => x !== id);

    this.form.controls.quantity.setValue(
      this.selectedSerialIds.length
    );
  }
  
  openSerialPicker(): void {
    if (!this.isSerialized || this.serialUnitsLoading || !this.availableSerials.length) return;
    this.modalStandards.open(SerialUnitPickerDialogComponent, 'selector', {
      panelClass: ['inv-seven-modal'],
      width: 'min(560px, calc(100vw - 24px))',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 28px)',
      autoFocus: false,
      data: {
        units: this.availableSerials,
        selectedIds: this.selectedSerialIds,
        articleName: this.chosen?.name || ''
      }
    }).afterClosed().subscribe((ids: number[] | undefined) => {
      if (!Array.isArray(ids)) return;
      this.selectedSerialIds = ids.map(Number);
      this.form.controls.quantity.setValue(this.selectedSerialIds.length);
      this.cdr.markForCheck();
    });
  }

  // Mantener el RUC como texto para no perder ceros iniciales.
  onRucInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value.replace(/\D/g, '').slice(0, this.documentLength);

    input.value = value;
    this.setDocumentQuery(value);
    this.buyerIdentityLookupCompleted = false;

    this.rucRequest?.unsubscribe();
    this.rucRequest = undefined;

    this.loadingRuc = false;
    this.sunatError = '';

    this.cdr.markForCheck();
  }

  consultarRuc(): void {
    const type = this.documentType;
    const document = this.documentQuery.trim();
    if (this.loadingRuc) return;
    if (!new RegExp('^\\d{' + this.documentLength + '}$').test(document)) {
      this.sunatError = 'El ' + type + ' debe contener ' + this.documentLength + ' dígitos.';
      this.toast.warning(this.sunatError, 'Documento del comprador');
      this.cdr.markForCheck();
      return;
    }
    this.loadingRuc = true;
    this.sunatError = '';
    this.cdr.markForCheck();

    const onFailure = (err: { error?: { error?: string }; status?: number }) => {
      if (this.documentQuery !== document || this.documentType !== type) return;
      this.loadingRuc = false;
      this.sunatError = String(err?.error?.error ||
        (err?.status === 0 ? 'No se pudo conectar con la API.' : 'No fue posible consultar el ' + type + '.'));
      this.toast.error(this.sunatError, 'Consulta de identidad');
      this.cdr.markForCheck();
    };
    if (type === 'RUC') {
      this.rucRequest = this.sunatApi.ruc(document).pipe(timeout(20000)).subscribe({
        next: result => {
          if (this.documentQuery !== document || this.documentType !== type) return;
          this.loadingRuc = false;
          if (result.businessName?.trim()) this.setBuyerNameFromLookup(result.businessName.trim());
          this.cdr.markForCheck();
        },
        error: onFailure
      });
    } else {
      this.rucRequest = this.sunatApi.dni(document).pipe(timeout(20000)).subscribe({
        next: result => {
          if (this.documentQuery !== document || this.documentType !== type) return;
          this.loadingRuc = false;
          const name = [result.first_name, result.first_last_name, result.second_last_name]
            .map(p => String(p ?? '').trim()).filter(Boolean).join(' ');
          if (name) this.setBuyerNameFromLookup(name);
          else { this.sunatError = 'RENIEC no devolvió un nombre completo. Puedes ingresarlo manualmente.'; this.toast.warning(this.sunatError, 'Consulta RENIEC'); }
          this.cdr.markForCheck();
        },
        error: onFailure
      });
    }
  }

  onSubmit(): void {
    if (this.submitting) return;
    if (!this.canAdvanceArticle) {
      this.toast.warning('Selecciona un artículo y completa la cantidad y el precio antes de confirmar.');
      return;
    }
    if (!this.canAdvanceCustomer) {
      this.toast.warning(this.benefitValidationMessage ||
        (this.customerBenefitsLoading
          ? 'Espera a que termine la consulta de beneficios del comprador.'
          : 'Identifica al comprador antes de confirmar.'));
      return;
    }
    if (this.benefitPaymentValidationMessage) {
      this.toast.warning(this.benefitPaymentValidationMessage);
      return;
    }
    if (this.isInstallmentSale && this.creditBuyerMissing) {
      this.toast.warning('Para registrar una venta en cuotas debes identificar al comprador.');
      return;
    }
    if (!this.paymentConfigurationValid) {
      this.toast.warning('Revisa la configuración del método de pago o de las cuotas antes de confirmar.');
      return;
    }
    if (!this.form.valid) {
      this.toast.warning('Revisa los datos de la venta antes de confirmar.');
      return;
    }

    this.submitting = true;
    const data = this.form.getRawValue();

    this.salesApi.quickSale({
      articleId: Number(data.articleId),
      quantity: Number(data.quantity),
      unitPrice: Number(data.unitPrice),
      customerName: data.customerName || '',
      customerId: data.customerId ? Number(data.customerId) : undefined,
      customerBenefitId: data.customerBenefitId ? Number(data.customerBenefitId) : undefined,
      cpeType: data.cpeType === '01' ? '01' : data.cpeType === '03' ? '03' : undefined,
      buyerDocumentType: this.documentQuery ? (this.documentType === 'RUC' ? '6' : '1') :
        (this.selectedCustomer?.documentNumber?.length === 11 ? '6' :
          this.selectedCustomer?.documentNumber?.length === 8 ? '1' : undefined),
      buyerDocumentNumber: this.documentQuery || this.selectedCustomer?.documentNumber || undefined,
      buyerAddress: this.selectedCustomer?.address || undefined,
      paymentMethod: this.effectivePaymentMethod,
      notes: data.notes || '',
      operationKey: crypto.randomUUID(),
      detailIds: this.isSerialized ? this.selectedSerialIds : [],
      
      installmentFrequency: this.isInstallmentSale
      ? this.form.controls.installmentFrequency.value || 'Mensual'
      : undefined,

      installmentCount: this.isInstallmentSale
        ? this.installmentCount
        : undefined,

      downPayment: this.isInstallmentSale
        ? this.downPayment
        : undefined
    }).subscribe({
      next: ({ saleId }) => {
        this.submitting = false;
        this.toast.success(`Venta #${saleId} registrada con stock actualizado.`);
        this.dialogRef.close(true);
      },
      error: err => {
        this.submitting = false;
        this.toast.error(String(err?.error?.error ?? 'No se pudo registrar la venta.'));
        this.cdr.markForCheck();
      }
    });
  }

  ngOnDestroy(): void {
    this.rucRequest?.unsubscribe();
    this.customerRequest?.unsubscribe();
    this.benefitsRequest?.unsubscribe();
    this.walletQrRequest?.unsubscribe();
  }
}
