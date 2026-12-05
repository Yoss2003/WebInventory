import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Estado vacío reutilizable; no sustituye las condiciones de carga de cada módulo. */
@Component({
  selector: 'app-ui-empty-state', standalone: true, imports: [MatIconModule],
  template: `<div class="ui-empty"><mat-icon aria-hidden="true">{{icon()}}</mat-icon>
    <strong>{{message()}}</strong><p>{{hint()}}</p></div>`,
  styles: [`
    :host {
      display:block;
      width:100%;
      max-width:100%;
      min-width:0;
    }
    .ui-empty {
      display:flex;
      flex-direction:column;
      align-items:center;
      justify-content:center;
      gap:7px;
      box-sizing:border-box;
      width:100%;
      max-width:720px;
      min-width:0;
      min-height:95px;
      margin:12px auto;
      padding:16px;
      border:1px dashed var(--inv-border-strong);
      border-radius:10px;
      background:var(--inv-panel-hover);
      color:var(--inv-muted);
      text-align:center;
    }
    mat-icon {
      width:26px;
      height:26px;
      font-size:26px;
      color:var(--inv-brand-ink);
    }
    strong {font-size:13px;color:var(--inv-text);}
    p {font-size:11px;line-height:1.5;margin:0;color:var(--inv-muted);}
  `]
})
export class UiEmptyStateComponent {
  readonly icon = input('inbox');
  readonly message = input('No hay registros');
  readonly hint = input('');
}
