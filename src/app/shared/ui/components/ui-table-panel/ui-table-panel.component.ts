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
  private firstLoadPending = true;
  private firstLoadObserved = false;

  @Input()
  set loading(value: boolean) {
    this.currentLoading = Boolean(value);
    if (this.currentLoading && this.firstLoadPending) {
      this.firstLoadObserved = true;
    } else if (!this.currentLoading && this.firstLoadObserved) {
      // La primera consulta terminó. Las recargas posteriores no vuelven a mostrar skeleton.
      this.firstLoadPending = false;
    }
  }

  get loading(): boolean { return this.currentLoading; }
  get showInitialSkeleton(): boolean { return this.firstLoadPending && this.currentLoading; }
}