import { TestBed } from '@angular/core/testing';
import { TableOverlayScrollbarService } from './table-overlay-scrollbar.service';

describe('TableOverlayScrollbarService', () => {
  let service: TableOverlayScrollbarService;
  let target: HTMLDivElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [TableOverlayScrollbarService] });
    service = TestBed.inject(TableOverlayScrollbarService);
    target = document.createElement('div');
    target.className = 'inv-core-table-wrap';
    target.style.overflowX = 'auto';
    target.style.overflowY = 'auto';
    target.appendChild(document.createElement('table'));
    document.body.appendChild(target);
  });

  afterEach(() => {
    target.remove();
    document.querySelectorAll('.inv-table-scroll-track').forEach(track => track.remove());
  });

  it('registra indicadores para una tabla con desplazamiento nativo', () => {
    (service as any).scan();

    expect(target.classList.contains('inv-overlay-scroll-target')).toBe(true);
    expect(document.querySelectorAll('.inv-table-scroll-track')).toHaveLength(2);
  });

  it('oculta los indicadores flotantes cuando se abre el menú lateral móvil', () => {
    (service as any).scan();

    const record = (service as any).records.get(target);
    const rect = new DOMRect(10, 10, 300, 200);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(rect);
    vi.spyOn(target, 'getClientRects').mockReturnValue([rect] as any);

    const previousWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    const drawer = document.createElement('div');
    drawer.className = 'sidenav-container sidebar-expanded';
    document.body.appendChild(drawer);

    try {
      record.horizontal.track.style.display = 'block';
      record.vertical.track.style.display = 'block';
      (service as any).render(record);

      expect(record.horizontal.track.style.display).toBe('none');
      expect(record.vertical.track.style.display).toBe('none');
    } finally {
      drawer.remove();
      if (previousWidth) Object.defineProperty(window, 'innerWidth', previousWidth);
      else delete (window as any).innerWidth;
    }
  });

  it('retira los indicadores y restaura el scroll nativo cuando deja de ser desplazable', () => {
    (service as any).scan();
    target.style.overflowX = 'hidden';
    target.style.overflowY = 'hidden';

    (service as any).scan();

    expect(target.classList.contains('inv-overlay-scroll-target')).toBe(false);
    expect(document.querySelectorAll('.inv-table-scroll-track')).toHaveLength(0);
  });

  it('limpia los indicadores si la tabla se retira del contenedor', () => {
    (service as any).scan();
    target.replaceChildren();

    (service as any).scan();

    expect(target.classList.contains('inv-overlay-scroll-target')).toBe(false);
    expect(document.querySelectorAll('.inv-table-scroll-track')).toHaveLength(0);
  });

  it('limpia los indicadores si el contenedor deja de ser una zona de tabla registrada', () => {
    (service as any).scan();
    target.classList.remove('inv-core-table-wrap');

    (service as any).scan();

    expect(target.classList.contains('inv-overlay-scroll-target')).toBe(false);
    expect(document.querySelectorAll('.inv-table-scroll-track')).toHaveLength(0);
  });
});
