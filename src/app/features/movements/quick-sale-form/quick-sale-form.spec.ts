import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { QuickSaleFormComponent } from './quick-sale-form';
import { ArticleService } from '../../../core/services/articles';
import { SerialUnitsService } from '../../../core/services/serial-units';
import { SalesService } from '../../../core/services/sales';
import { CustomerService } from '../../../core/services/customers';
import { ExternalConsultasService } from '../../../core/services/external-consultas';
import { CompanySettingsService } from '../../../core/services/company-settings';
import { ToastService } from '../../../shared/toast/toast.service';
import { ModalStandardService } from '../../../shared/ui/services/modal-standard.service';

describe('QuickSaleFormComponent - QR de billetera', () => {
  let getWalletQrMock: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<QuickSaleFormComponent>;

  const loadWalletQr = (component: QuickSaleFormComponent): void => {
    (component as unknown as { loadWalletQr: () => void }).loadWalletQr();
  };

  beforeEach(async () => {
    getWalletQrMock = vi.fn().mockReturnValue(of({ qrBilletera: 'https://example.com/pago' }));

    await TestBed.configureTestingModule({
      imports: [QuickSaleFormComponent],
      providers: [
        { provide: ArticleService, useValue: {} },
        { provide: SerialUnitsService, useValue: {} },
        { provide: SalesService, useValue: {} },
        { provide: CustomerService, useValue: {} },
        { provide: ExternalConsultasService, useValue: {} },
        { provide: CompanySettingsService, useValue: { getWalletQr: getWalletQrMock } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        { provide: ModalStandardService, useValue: {} },
        { provide: MatDialogRef, useValue: { close: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(QuickSaleFormComponent);
  });

  afterEach(() => fixture.destroy());

  it('no consulta el QR si el método seleccionado no es billetera digital', () => {
    const component = fixture.componentInstance;
    component.form.controls.paymentMethod.setValue('Efectivo');
    component.form.controls.walletProvider.setValue('Yape');

    loadWalletQr(component);

    expect(getWalletQrMock).not.toHaveBeenCalled();
    expect(component.walletQrDataUrl).toBe('');
  });

  it('carga y genera localmente el QR de la empresa para una billetera seleccionada', () => {
    const component = fixture.componentInstance;
    component.form.controls.paymentMethod.setValue('Billetera digital');
    component.form.controls.walletProvider.setValue('Yape');

    loadWalletQr(component);

    expect(getWalletQrMock).toHaveBeenCalledTimes(1);
    expect(component.walletQrDataUrl).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(component.walletQrLoading).toBe(false);
    expect(component.walletQrUnavailable).toBe(false);
    expect(component.walletQrError).toBe('');
  });

  it('informa cuando la empresa no tiene un QR configurado', () => {
    getWalletQrMock.mockReturnValue(of({ qrBilletera: null }));
    const component = fixture.componentInstance;
    component.form.controls.paymentMethod.setValue('Billetera digital');
    component.form.controls.walletProvider.setValue('Plin');

    loadWalletQr(component);

    expect(component.walletQrUnavailable).toBe(true);
    expect(component.walletQrDataUrl).toBe('');
    expect(component.walletQrError).toBe('');
  });

  it('mantiene disponible el registro manual y permite reintentar si falla la consulta', () => {
    getWalletQrMock.mockReturnValue(throwError(() => new Error('API no disponible')));
    const component = fixture.componentInstance;
    component.form.controls.paymentMethod.setValue('Billetera digital');
    component.form.controls.walletProvider.setValue('Bim');

    loadWalletQr(component);

    expect(component.walletQrLoading).toBe(false);
    expect(component.walletQrError).toContain('No se pudo cargar el QR');
    expect(component.paymentConfigurationValid).toBe(true);

    getWalletQrMock.mockReturnValue(of({ qrBilletera: 'https://example.com/pago' }));
    component.retryWalletQr();

    expect(getWalletQrMock).toHaveBeenCalledTimes(2);
    expect(component.walletQrError).toBe('');
    expect(component.walletQrDataUrl).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
  });

  it('no vuelve a consultar el QR después de cargarlo correctamente', () => {
    const component = fixture.componentInstance;
    component.form.controls.paymentMethod.setValue('Billetera digital');
    component.form.controls.walletProvider.setValue('Yape');

    loadWalletQr(component);
    loadWalletQr(component);

    expect(getWalletQrMock).toHaveBeenCalledTimes(1);
  });
});
