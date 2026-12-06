import { Directive, HostListener, inject } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

/**
 * Makes the shared information tooltip usable with a normal tap on touch
 * screens, while preserving the standard hover/focus behavior on desktop.
 */
@Directive({
  selector: 'button.inv-info-button[matTooltip]:not([data-info-action])',
  standalone: true
})
export class InvInfoTooltipDirective {
  private readonly tooltip = inject(MatTooltip);

  constructor() {
    // The tooltip is opened explicitly on click; a long-press is not required.
    this.tooltip.touchGestures = 'off';
  }

  @HostListener('click')
  showTooltip(): void {
    if (!this.tooltip.disabled) {
      // Tap is an explicit request for information. Calling show() avoids
      // relying on MatTooltip's long-press gesture or an out-of-sync toggle.
      this.tooltip.show(0);
    }
  }

  @HostListener('blur')
  hideTooltip(): void {
    this.tooltip.hide(0);
  }

  @HostListener('keydown.escape')
  closeTooltip(): void {
    this.tooltip.hide(0);
  }
}
