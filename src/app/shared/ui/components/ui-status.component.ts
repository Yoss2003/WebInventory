import { Component, input } from '@angular/core';

/** Etiqueta para estados de filas y tarjetas. */
@Component({
  selector: 'app-ui-status',
  standalone: true,
  template: `<span class="ui-v2-status" [class.ui-v2-status--success]="tone() === 'success'"
    [class.ui-v2-status--danger]="tone() === 'danger'"
    [class.ui-v2-status--warning]="tone() === 'warning'"
    [class.ui-v2-status--neutral]="tone() === 'neutral'">{{ label() }}</span>`,
  styles: [`
    :host {display:inline-flex; vertical-align:middle;}
    .ui-v2-status { display:inline-flex;align-items:center; min-height:27px;
      border-radius:100px; border:1px solid var(--inv-brand-border); background:var(--inv-brand-soft);
      color:var(--inv-brand-ink); padding:4px 10px; box-sizing:border-box;
      font-size:11px; font-weight:700; line-height:1.3; }
    .ui-v2-status--success {border-color:var(--inv-success-border);background:var(--inv-success-bg);color:var(--inv-success);}
    .ui-v2-status--danger {border-color:var(--inv-danger-border);background:var(--inv-danger-bg);color:var(--inv-danger);}
    .ui-v2-status--warning {border-color:var(--inv-warning-border);background:var(--inv-warning-bg);color:var(--inv-warning);}
    .ui-v2-status--neutral {border-color:var(--inv-neutral-border);background:var(--inv-neutral-bg);color:var(--inv-neutral);}
  `]
})
export class UiStatusComponent {
  readonly label = input.required<string>();
  readonly tone = input<'success' | 'danger' | 'warning' | 'neutral'>('success');
}
