export const environment = {
  paymentCheckout: {
    izipayWebCore: {
      sandboxScriptUrl: 'https://sandbox-checkout.izipay.pe/payments/v1/js/index.js',
      productionScriptUrl: 'https://checkout.izipay.pe/payments/v1/js/index.js'
    }
  }
} as const;
