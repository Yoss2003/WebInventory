import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, PLATFORM_ID, ViewChild, effect, inject } from '@angular/core';
import { AppToast, ToastService, ToastType } from './toast.service';
import { UiButtonDirective } from '../ui/directives/ui-button.directive';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule, UiButtonDirective],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.scss'
})
export class ToastContainerComponent implements AfterViewInit, OnDestroy {
  @ViewChild('toastStack', { static: true }) private stack?: ElementRef<HTMLElement>;

  private readonly document = inject(DOCUMENT);
  private readonly platform = inject(PLATFORM_ID);
  readonly alerts = inject(ToastService);
  private latestRaisedToast = 0;

  readonly trackToast = (_index: number, toast: AppToast): number => toast.id;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platform)) return;

    const element = this.stack?.nativeElement;
    if (!element) return;

    // El body evita que el contenedor quede atrapado en el stacking context de app-root.
    this.document.body.appendChild(element);
    if (this.alerts.toasts().length && typeof element.showPopover === 'function') {
      element.showPopover();
    }
  }

  ngOnDestroy(): void {
    const element = this.stack?.nativeElement;
    if (!element || !isPlatformBrowser(this.platform)) return;

    this.hidePopover(element);
    element.remove();
  }

  private readonly keepVisibleAboveDialogs = effect(() => {
    this.alerts.toasts();

    if (!isPlatformBrowser(this.platform)) return;

    queueMicrotask(() => {
      const element = this.stack?.nativeElement;
      if (!element?.isConnected) return;

      const activeToasts = this.alerts.toasts();
      if (!activeToasts.length) {
        this.hidePopover(element);
        return;
      }

      const newestToastId = activeToasts[activeToasts.length - 1].id;
      if (newestToastId <= this.latestRaisedToast) return;
      this.latestRaisedToast = newestToastId;

      if (typeof element.showPopover !== 'function') return;

      // Un mensaje nuevo vuelve a colocar el popover encima de los diálogos abiertos.
      this.hidePopover(element);
      element.showPopover();
    });
  });

  private hidePopover(element: HTMLElement): void {
    if (
      typeof element.hidePopover === 'function' &&
      element.matches(':popover-open')
    ) {
      element.hidePopover();
    }
  }

  icon(type: ToastType): string {
    return type === 'success' ? '✓' : type === 'error' ? '!' : type === 'warning' ? '!' : 'i';
  }
}
