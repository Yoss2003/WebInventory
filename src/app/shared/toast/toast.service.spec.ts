import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('muestra avisos de éxito y error con duraciones diferentes', () => {
    service.success('Empresa registrada');
    service.error('El servidor rechazó el plan');

    expect(service.toasts().length).toBe(2);
    expect(service.toasts()[0].type).toBe('success');
    expect(service.toasts()[1].type).toBe('error');
    expect(service.toasts()[1].durationMs).toBeGreaterThan(service.toasts()[0].durationMs);
  });

  it('mantiene como máximo cuatro notificaciones y descarta los temporizadores de las más antiguas', () => {
    for (let i = 0; i < 7; i++) service.info('Mensaje ' + i);

    expect(service.toasts()).toHaveLength(4);
    expect(service.toasts()[0].message).toBe('Mensaje 3');

    vi.advanceTimersByTime(5000);
    expect(service.toasts().every(toast => toast.message !== 'Mensaje 0')).toBe(true);
  });

  it('mantiene el toast durante la salida y lo retira al terminar el temporizador registrado', () => {
    const id = service.info('Inventario actualizado');

    service.dismiss(id);
    expect(service.toasts()[0].closing).toBe(true);

    vi.advanceTimersByTime(319);
    expect(service.toasts()).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(service.toasts()).toHaveLength(0);
  });

  it('retira inmediatamente las notificaciones cuando el sistema solicita movimiento reducido', () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: () => ({ matches: true }) as MediaQueryList
    });

    const id = service.info('Notificación accesible');
    service.dismiss(id);

    expect(service.toasts()).toHaveLength(0);

    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', originalMatchMedia);
    } else {
      delete (window as Window & { matchMedia?: typeof window.matchMedia }).matchMedia;
    }
  });

  it('limita las duraciones solicitadas a un rango seguro', () => {
    const tooShort = service.show('Mensaje breve', 'info', 'Prueba', 100);
    const tooLong = service.show('Mensaje largo', 'info', 'Prueba', 999999);
    const invalid = service.show('Mensaje sin duración válida', 'info', 'Prueba', Number.NaN);

    expect(service.toasts().find(toast => toast.id === tooShort)?.durationMs).toBe(2500);
    expect(service.toasts().find(toast => toast.id === tooLong)?.durationMs).toBe(15000);
    expect(service.toasts().find(toast => toast.id === invalid)?.durationMs).toBe(5000);
  });
});
