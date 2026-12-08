import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Fila vacía estándar para tablas nativas. Se declara directamente dentro de
 * tbody, por lo que las cabeceras y el layout de tabla permanecen visibles.
 */
@Component({
  selector: 'tr[appUiTableEmptyRow]',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <td [attr.colspan]="colspan">
      <div class="ui-table-empty" role="status" aria-live="polite">
        <mat-icon aria-hidden="true">{{ icon }}</mat-icon>
        <strong>{{ message }}</strong>
        <span *ngIf="hint">{{ hint }}</span>
      </div>
    </td>
  `,
  styles: [`
    :host td {
      padding: 10px 12px;
      text-align: center;
      border-bottom: 0;
    }
    .ui-table-empty {
      display: flex;
      min-height: 84px;
      box-sizing: border-box;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 14px;
      border: 1px dashed var(--inv-border-strong);
      border-radius: 10px;
      background: var(--inv-panel-hover);
      color: var(--inv-muted);
      text-align: center;
    }
    mat-icon {
      width: 24px;
      height: 24px;
      font-size: 24px;
      color: var(--inv-brand-ink);
    }
    strong { color: var(--inv-text); font-size: 13px; }
    span { color: var(--inv-muted); font-size: 11px; line-height: 1.45; }
    @media (max-width: 1024px) and (orientation: landscape) {
      .ui-table-empty {
        position: sticky;
        left: 0;
        width: calc(100vw - 48px);
        max-width: calc(100vw - 48px);
      }
    }
  `]
})
export class UiTableEmptyRowComponent {
  @Input() colspan = 1;
  @Input() message = 'No hay registros';
  @Input() hint = '';
  @Input() icon = 'inbox';
}
