import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ui-table-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './ui-table-panel.component.html',
  styleUrl: './ui-table-panel.component.scss'
})
export class UiTablePanelComponent {
  @Input() mode: 'fill' | 'content' = 'fill';
  @Input() label = 'registros';

  readonly skeletonRows = [0, 1, 2, 3, 4, 5];
  readonly skeletonCells = [0, 1, 2, 3, 4];
  private currentLoading = false;
  private firstLoadPending = false;
  private loadingInputInitialized = false;

  @Input()
  set loading(value: boolean) {
    this.currentLoading = Boolean(value);
    if (!this.loadingInputInitialized) {
      this.loadingInputInitialized = true;
      this.firstLoadPending = this.currentLoading;
    } else if (!this.currentLoading) {
      // Una vez terminada la primera consulta, las actualizaciones no vuelven a mostrar skeleton.
      this.firstLoadPending = false;
    }
  }

  get loading(): boolean { return this.currentLoading; }
  get showInitialSkeleton(): boolean { return this.firstLoadPending && this.currentLoading; }
}