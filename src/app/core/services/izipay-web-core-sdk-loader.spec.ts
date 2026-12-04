import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IzipayWebCoreSdkLoader } from './izipay-web-core-sdk-loader';

describe('IzipayWebCoreSdkLoader', () => {
  let loader: IzipayWebCoreSdkLoader;
  let documentRef: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [IzipayWebCoreSdkLoader]
    });
    loader = TestBed.inject(IzipayWebCoreSdkLoader);
    documentRef = TestBed.inject(DOCUMENT);
  });

  afterEach(() => {
    documentRef.getElementById('izipay-web-core-sandbox-sdk')?.remove();
    documentRef.getElementById('izipay-web-core-production-sdk')?.remove();
  });

  it('loads the official Sandbox script URL once for repeated calls', async () => {
    const firstLoad = loader.load('Sandbox');
    const secondLoad = loader.load('Sandbox');

    expect(firstLoad).toBe(secondLoad);

    const script = documentRef.getElementById(
      'izipay-web-core-sandbox-sdk'
    ) as HTMLScriptElement | null;

    expect(script?.src).toBe(
      'https://sandbox-checkout.izipay.pe/payments/v1/js/index.js'
    );
    expect(script?.async).toBe(true);

    script?.dispatchEvent(new Event('load'));
    await firstLoad;
  });

  it('loads the official Production script URL when explicitly selected', async () => {
    const loading = loader.load('Production');
    const script = documentRef.getElementById(
      'izipay-web-core-production-sdk'
    ) as HTMLScriptElement | null;

    expect(script?.src).toBe('https://checkout.izipay.pe/payments/v1/js/index.js');

    script?.dispatchEvent(new Event('load'));
    await loading;
  });

  it('does not mix Sandbox and Production scripts in the same checkout session', async () => {
    const loading = loader.load('Sandbox');
    await expect(loader.load('Production')).rejects.toThrow(
      'No se pueden mezclar los entornos Sandbox y Production'
    );

    documentRef.getElementById('izipay-web-core-sandbox-sdk')?.dispatchEvent(new Event('load'));
    await loading;
    expect(documentRef.getElementById('izipay-web-core-production-sdk')).toBeNull();
  });

  it('removes a failed script and allows a clean retry', async () => {
    const failedLoad = loader.load('Sandbox');
    const failedScript = documentRef.getElementById('izipay-web-core-sandbox-sdk');

    failedScript?.dispatchEvent(new Event('error'));
    await expect(failedLoad).rejects.toThrow('No se pudo cargar el SDK Web Core de Izipay.');
    expect(documentRef.getElementById('izipay-web-core-sandbox-sdk')).toBeNull();

    const retry = loader.load('Sandbox');
    const retryScript = documentRef.getElementById('izipay-web-core-sandbox-sdk');
    expect(retryScript).not.toBeNull();
    retryScript?.dispatchEvent(new Event('load'));
    await retry;
  });

  it('rejects loading during server-side rendering', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        IzipayWebCoreSdkLoader,
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    });

    const serverLoader = TestBed.inject(IzipayWebCoreSdkLoader);
    await expect(serverLoader.load('Sandbox')).rejects.toThrow(
      'Izipay Web Core solo puede cargarse en el navegador.'
    );
  });
});
