import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ModalShellComponent } from './modal-shell.component';
import { ModalStandardService } from '../../services/modal-standard.service';

describe('ModalShellComponent', () => {
  let component: ModalShellComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ModalStandardService,
        { provide: MatDialog, useValue: { open: vi.fn() } }
      ]
    });

    component = TestBed.runInInjectionContext(() => new ModalShellComponent());
  });

  it('emits only a valid and enabled section selection', () => {
    const changed: number[] = [];
    component.sections = [
      { id: 'identity', label: 'Identificación' },
      { id: 'logistics', label: 'Logística', disabled: true },
      { id: 'finance', label: 'Finanzas' }
    ];
    component.activeSection = 0;
    component.sectionChange.subscribe(index => changed.push(index));

    component.selectSection(-1);
    component.selectSection(0);
    component.selectSection(1);
    component.selectSection(3);
    component.selectSection(2);

    expect(changed).toEqual([2]);
  });

  it('hides the footer when the selected modal type does not use actions', () => {
    component.type = 'detail';
    expect(component.showFooter).toBe(false);

    component.type = 'mainForm';
    component.footerVisible = true;
    component.footerActions = [];
    expect(component.showFooter).toBe(false);
  });

  it('prevents a second footer action while a submission is busy', () => {
    component.type = 'mainForm';
    component.busyActionId = 'primary';

    const primary = component.effectiveActions.find(action => action.id === 'primary');
    expect(primary).toBeDefined();
    expect(component.isDisabled(primary!)).toBe(true);

    component.busyActionId = null;
    expect(component.isDisabled(primary!)).toBe(false);
  });

  it('exposes the catalog loading text when an action is busy', () => {
    component.type = 'mainForm';
    expect(component.effectiveLoadingText).toBe('Cargando');

    component.loadingText = 'Guardando cambios...';
    expect(component.effectiveLoadingText).toBe('Guardando cambios...');
  });
});
