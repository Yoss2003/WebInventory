import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UiButtonDirective } from './ui-button.directive';

@Component({
  standalone: true,
  imports: [UiButtonDirective],
  template: `
    <button appUiButton="primary"
      [uiButtonLoading]="loading()"
      [uiButtonLoadingText]="loadingText()"
      [uiButtonSize]="size()"
      [uiButtonBlock]="true">Guardar</button>
  `
})
class UiButtonDirectiveHost {
  loading = signal(true);
  loadingText = signal('Cargando...');
  size = signal<'default' | 'compact' | 'large'>('compact');
}

describe('UiButtonDirective loading state', () => {
  it('shows a spinner and the configured loading text without removing the button label', async () => {
    await TestBed.configureTestingModule({ imports: [UiButtonDirectiveHost] }).compileComponents();
    const fixture = TestBed.createComponent(UiButtonDirectiveHost);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const loading = button.querySelector('.ui-v2-button__loading') as HTMLElement;
    expect(button.classList.contains('ui-v2-button--loading')).toBe(true);
    expect(button.classList.contains('ui-v2-button--size-compact')).toBe(true);
    expect(button.classList.contains('ui-v2-button--block')).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-live')).toBe('polite');
    expect(loading).not.toBeNull();
    expect(loading.getAttribute('role')).toBe('status');
    expect(loading.getAttribute('aria-live')).toBe('polite');
    expect(loading.querySelector('.ui-v2-button__loading-spinner')).not.toBeNull();
    expect(loading.querySelector('.ui-v2-button__loading-text')?.textContent).toBe('Cargando...');
    expect(button.textContent).toContain('Guardar');

    fixture.componentInstance.loadingText.set('Consultando...');
    fixture.componentInstance.size.set('large');
    fixture.detectChanges();
    expect(button.classList.contains('ui-v2-button--size-compact')).toBe(false);
    expect(button.classList.contains('ui-v2-button--size-large')).toBe(true);
    expect(loading.textContent).toBe('Consultando...');

    fixture.componentInstance.loading.set(false);
    fixture.detectChanges();

    expect(button.classList.contains('ui-v2-button--loading')).toBe(false);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    expect(button.hasAttribute('aria-live')).toBe(false);
    expect(loading.textContent).toBe('Consultando...');
  });
});
