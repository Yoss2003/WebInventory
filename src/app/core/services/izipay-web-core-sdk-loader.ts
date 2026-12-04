import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { environment } from '../../../environments/environment';
import type { PaymentProviderEnvironment } from './payment-orders';

const SCRIPT_IDS: Record<PaymentProviderEnvironment, string> = {
  Sandbox: 'izipay-web-core-sandbox-sdk',
  Production: 'izipay-web-core-production-sdk'
};

/**
 * Loads the official Izipay Web Core script for the environment selected by the API
 * payment attempt. It intentionally does not instantiate the SDK or infer LoadForm
 * configuration: those details remain behind the provider contract boundary.
 */
@Injectable({ providedIn: 'root' })
export class IzipayWebCoreSdkLoader {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly loadPromises = new Map<PaymentProviderEnvironment, Promise<void>>();
  private requestedEnvironment: PaymentProviderEnvironment | null = null;

  load(paymentEnvironment: PaymentProviderEnvironment): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return Promise.reject(new Error('Izipay Web Core solo puede cargarse en el navegador.'));
    }

    if (this.requestedEnvironment && this.requestedEnvironment !== paymentEnvironment) {
      return Promise.reject(
        new Error('No se pueden mezclar los entornos Sandbox y Production en una misma sesión de checkout.')
      );
    }

    const existingPromise = this.loadPromises.get(paymentEnvironment);
    if (existingPromise) return existingPromise;

    const scriptUrl = this.getScriptUrl(paymentEnvironment);
    const target = this.document.head ?? this.document.body;
    if (!target) {
      return Promise.reject(new Error('No se encontró un contenedor para cargar Izipay Web Core.'));
    }

    this.requestedEnvironment = paymentEnvironment;

    const script = this.document.createElement('script');
    script.id = SCRIPT_IDS[paymentEnvironment];
    script.src = scriptUrl;
    script.async = true;
    script.dataset['provider'] = 'izipay';
    script.dataset['environment'] = paymentEnvironment;

    const loadPromise = new Promise<void>((resolve, reject) => {
      script.onload = () => {
        script.dataset['loaded'] = 'true';
        resolve();
      };

      script.onerror = () => {
        script.remove();
        this.loadPromises.delete(paymentEnvironment);
        this.requestedEnvironment = null;
        reject(new Error('No se pudo cargar el SDK Web Core de Izipay.'));
      };

      target.appendChild(script);
    });

    this.loadPromises.set(paymentEnvironment, loadPromise);
    return loadPromise;
  }

  private getScriptUrl(paymentEnvironment: PaymentProviderEnvironment): string {
    return paymentEnvironment === 'Sandbox'
      ? environment.paymentCheckout.izipayWebCore.sandboxScriptUrl
      : environment.paymentCheckout.izipayWebCore.productionScriptUrl;
  }
}
