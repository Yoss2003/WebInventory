import { UiPaginationComponent } from './ui-pagination.component';

describe('UiPaginationComponent', () => {
  it('calculates page ranges and total pages', () => {
    const component = new UiPaginationComponent();
    component.totalItems = 27;
    component.page = 2;
    component.pageSize = 10;

    expect(component.totalPages).toBe(3);
    expect(component.startItem).toBe(11);
    expect(component.endItem).toBe(20);
  });

  it('returns an empty range when there are no records', () => {
    const component = new UiPaginationComponent();
    component.totalItems = 0;

    expect(component.totalPages).toBe(1);
    expect(component.startItem).toBe(0);
    expect(component.endItem).toBe(0);
  });

  it('emits a corrected page when the total shrinks', () => {
    const component = new UiPaginationComponent();
    const emitted: number[] = [];
    component.totalItems = 12;
    component.page = 2;
    component.pageChange.subscribe(page => emitted.push(page));

    component.totalItems = 10;
    component.ngOnChanges({
      totalItems: {
        previousValue: 12,
        currentValue: 10,
        firstChange: false,
        isFirstChange: () => false
      }
    });

    expect(emitted).toEqual([1]);
  });

  it('clamps navigation requests to the available page range', () => {
    const component = new UiPaginationComponent();
    const emitted: number[] = [];
    component.totalItems = 15;
    component.pageChange.subscribe(page => {
      emitted.push(page);
      component.page = page;
    });

    component.goTo(99);
    component.goTo(0);

    expect(emitted).toEqual([2, 1]);
  });

  it('changes the page size only to an allowed option and resets to page one', () => {
    const component = new UiPaginationComponent();
    const sizes: number[] = [];
    const pages: number[] = [];
    component.page = 3;
    component.pageSizeChange.subscribe(size => sizes.push(size));
    component.pageChange.subscribe(page => pages.push(page));

    component.changePageSize({ target: { value: '20' } } as unknown as Event);
    component.changePageSize({ target: { value: '15' } } as unknown as Event);

    expect(sizes).toEqual([20]);
    expect(pages).toEqual([1]);
  });
});
