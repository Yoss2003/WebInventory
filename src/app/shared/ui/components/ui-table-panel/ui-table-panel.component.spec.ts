import { UiTablePanelComponent } from './ui-table-panel.component';

describe('UiTablePanelComponent initial loading skeleton', () => {
  it('shows placeholders for the first loading cycle only', () => {
    const component = new UiTablePanelComponent();

    component.loading = false;
    expect(component.showInitialSkeleton).toBe(false);

    component.loading = true;
    expect(component.showInitialSkeleton).toBe(true);

    component.loading = false;
    expect(component.showInitialSkeleton).toBe(false);

    component.loading = true;
    expect(component.showInitialSkeleton).toBe(false);
  });

  it('shows the skeleton when the component is first created in a loading state', () => {
    const component = new UiTablePanelComponent();
    component.loading = true;

    expect(component.showInitialSkeleton).toBe(true);
  });
});
