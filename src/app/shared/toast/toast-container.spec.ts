import { TestBed } from '@angular/core/testing';
import { ToastContainerComponent } from './toast-container';
import { AppToast, ToastService } from './toast.service';

describe('ToastContainerComponent', () => {
  it('tracks rendered notifications by their stable identifier', () => {
    TestBed.configureTestingModule({ providers: [ToastService] });
    const component = TestBed.runInInjectionContext(() => new ToastContainerComponent());
    const toast = { id: 42 } as AppToast;

    expect(component.trackToast(0, toast)).toBe(42);
  });

  it('uses distinct accessible symbols for each notification kind', () => {
    TestBed.configureTestingModule({ providers: [ToastService] });
    const component = TestBed.runInInjectionContext(() => new ToastContainerComponent());

    expect(component.icon('success')).toBe('✓');
    expect(component.icon('error')).toBe('!');
    expect(component.icon('warning')).toBe('!');
    expect(component.icon('info')).toBe('i');
  });
});
