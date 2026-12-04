import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { UiButtonDirective } from '../ui/directives/ui-button.directive';

export type PaymentCheckoutPanelState =
  | 'preparing'
  | 'waiting'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'review-required'
  | 'unavailable';

export interface PaymentCheckoutPanelModel {
  state: PaymentCheckoutPanelState;
  amount: number;
  currency: string;
  qrImageSrc?: string | null;
  reference?: string | null;
  expiresAtUtc?: string | null;
  message?: string | null;
  canRefresh?: boolean;
  canCancel?: boolean;
}

/**
 * Provider-neutral checkout presentation. The future provider adapter maps its verified
 * session/result to this view model; this component never treats a browser callback as payment proof.
 */
@Component({
  selector: 'app-payment-checkout-panel',
  standalone: true,
  imports: [CommonModule, MatIconModule, UiButtonDirective],
  templateUrl: './payment-checkout-panel.html',
  styleUrl: './payment-checkout-panel.scss'
})
export class PaymentCheckoutPanelComponent {
  @Input({ required: true }) model!: PaymentCheckoutPanelModel;
  @Output() readonly refreshRequested = new EventEmitter<void>();
  @Output() readonly cancelRequested = new EventEmitter<void>();

  get title(): string {
    switch (this.model?.state) {
      case 'preparing': return 'Preparando el pago';
      case 'waiting': return 'Esperando el pago';
      case 'approved': return 'Pago confirmado';
      case 'rejected': return 'Pago no aprobado';
      case 'expired': return 'Código vencido';
      case 'review-required': return 'Pago en revisión';
      case 'unavailable': return 'Pago no disponible';
      default: return 'Estado del pago';
    }
  }

  get icon(): string {
    switch (this.model?.state) {
      case 'approved': return 'check_circle';
      case 'rejected':
      case 'expired':
      case 'unavailable': return 'error_outline';
      case 'review-required': return 'support_agent';
      case 'preparing': return 'hourglass_top';
      default: return 'qr_code_2';
    }
  }

  get amountLabel(): string {
    const amount = Number(this.model?.amount);
    if (!Number.isFinite(amount)) return '—';
    const currency = String(this.model?.currency || '').toUpperCase();
    return `${currency} ${amount.toFixed(2)}`.trim();
  }

  get expiryLabel(): string {
    const raw = this.model?.expiresAtUtc;
    if (!raw) return '';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(date);
  }

  get defaultMessage(): string {
    switch (this.model?.state) {
      case 'preparing':
        return 'Estamos preparando la operación. No inicies otro intento mientras se completa este proceso.';
      case 'waiting':
        return this.model?.qrImageSrc
          ? 'Escanea el código y completa el pago desde tu aplicación. OmniStock actualizará el estado desde el servidor.'
          : 'La operación está registrada. La información del código de pago aparecerá cuando el proveedor entregue una sesión válida.';
      case 'approved':
        return 'El servidor confirmó el pago. La venta se completará cuando la API finalice la liquidación.';
      case 'rejected':
        return 'El proveedor informó que el pago no fue aprobado. Comprueba el estado actualizado antes de volver a intentarlo.';
      case 'expired':
        return 'El código de pago venció. El inventario solo se liberará cuando el servidor confirme que no existe un cobro pendiente.';
      case 'review-required':
        return 'El resultado del pago no pudo reconciliarse automáticamente. No repitas el cobro; se requiere una revisión.';
      case 'unavailable':
        return 'No se pudo iniciar el checkout. No se ha confirmado ningún pago.';
      default:
        return '';
    }
  }
}
