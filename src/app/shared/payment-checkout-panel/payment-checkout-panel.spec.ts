import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PaymentCheckoutPanelComponent, PaymentCheckoutPanelModel } from './payment-checkout-panel';

describe('PaymentCheckoutPanelComponent', () => {
  let fixture: ComponentFixture<PaymentCheckoutPanelComponent>;

  const model: PaymentCheckoutPanelModel = {
    state: 'waiting',
    amount: 39.8,
    currency: 'PEN',
    reference: 'ORDER-100',
    canRefresh: true,
    canCancel: true
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PaymentCheckoutPanelComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PaymentCheckoutPanelComponent);
    fixture.componentRef.setInput('model', model);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('shows the order amount and does not invent a QR image', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('PEN 39.80');
    expect(element.textContent).toContain('Esperando el pago');
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toContain('ORDER-100');
  });

  it('renders a QR image only when supplied by the checkout adapter', () => {
    fixture.componentRef.setInput('model', {
      ...model,
      qrImageSrc: 'data:image/png;base64,AA=='
    });
    fixture.detectChanges();

    const image = (fixture.nativeElement as HTMLElement).querySelector('img');
    expect(image?.getAttribute('src')).toBe('data:image/png;base64,AA==');
  });

  it('emits an explicit refresh request without changing payment state', () => {
    const component = fixture.componentInstance;
    const refresh = vi.fn();
    component.refreshRequested.subscribe(refresh);

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('button')
      ?.click();

    expect(refresh).toHaveBeenCalledOnce();
    expect(component.model.state).toBe('waiting');
  });

  it('does not show checkout actions for a completed payment', () => {
    fixture.componentRef.setInput('model', {
      ...model,
      state: 'approved',
      canRefresh: false,
      canCancel: false
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('button')).toHaveLength(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Pago confirmado');
  });

  it('emits cancellation only when the view model allows it', () => {
    const component = fixture.componentInstance;
    const cancel = vi.fn();
    component.cancelRequested.subscribe(cancel);

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    buttons[1]?.click();

    expect(cancel).toHaveBeenCalledOnce();
  });
});
