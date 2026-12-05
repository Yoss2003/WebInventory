import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UiTableEmptyRowComponent } from './ui-table-empty-row.component';

@Component({
  standalone: true,
  imports: [UiTableEmptyRowComponent],
  template: `
    <table>
      <thead><tr><th>Uno</th><th>Dos</th><th>Tres</th><th>Cuatro</th></tr></thead>
      <tbody>
        <tr appUiTableEmptyRow [colspan]="4" icon="inventory_2"
          message="No hay artículos" hint="Registra un artículo para comenzar."></tr>
      </tbody>
    </table>
  `
})
class TableHostComponent {}

describe('UiTableEmptyRowComponent', () => {
  let fixture: ComponentFixture<TableHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableHostComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(TableHostComponent);
    fixture.detectChanges();
  });

  it('keeps the table header and renders the empty message in a full-width tbody row', () => {
    const table: HTMLTableElement = fixture.nativeElement.querySelector('table');
    const headerCells = table.querySelectorAll('thead th');
    const emptyRow: HTMLTableRowElement = table.querySelector('tbody tr[appUiTableEmptyRow]')!;
    const emptyCell = emptyRow.querySelector('td');

    expect(headerCells).toHaveLength(4);
    expect(emptyCell?.getAttribute('colspan')).toBe('4');
    expect(emptyRow.querySelector('strong')?.textContent).toContain('No hay artículos');
    expect(emptyRow.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
    expect(emptyRow.querySelector('span')?.textContent).toContain('Registra un artículo para comenzar.');
  });
});
