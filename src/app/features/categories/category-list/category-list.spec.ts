import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { CategoryListComponent } from './category-list';
import { CategoryService } from '../../../core/services/category';
import { ToastService } from '../../../shared/toast/toast.service';

describe('CategoryListComponent', () => {
  it('creates and loads categories', async () => {
    await TestBed.configureTestingModule({
      imports: [CategoryListComponent],
      providers: [
        provideNoopAnimations(),
        { provide: CategoryService, useValue: {getCategories: () => of([])} },
        { provide: MatDialog, useValue: {open: () => ({afterClosed: () => of(false)})} },
        { provide: ToastService, useValue: {success: () => null, error: () => null, warning: () => null, info: () => null} }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.dataSource.data).toEqual([]);
    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.querySelector('app-ui-pagination')).toBeNull();
  });
});


  it('uses the shared paginator for parent categories and expanded subcategories', async () => {
    const rows = [
      { id: 1, name: 'Grupo principal', parentCategoryId: null, isActive: true, description: '' },
      ...Array.from({ length: 7 }, (_, index) => ({
        id: index + 2,
        name: 'Subcategoría ' + (index + 1),
        parentCategoryId: 1,
        isActive: true,
        description: ''
      }))
    ];
    await TestBed.configureTestingModule({
      imports: [CategoryListComponent],
      providers: [
        provideNoopAnimations(),
        { provide: CategoryService, useValue: { getCategories: () => of(rows) } },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(false) }) } },
        { provide: ToastService, useValue: { success: () => null, error: () => null, warning: () => null, info: () => null } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.expandedElement = fixture.componentInstance.dataSource.data[0];
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('app-ui-pagination').length).toBe(2);
    expect(fixture.componentInstance.paginatedParents).toHaveLength(1);
    expect(fixture.componentInstance.getPaginatedSubcategories(fixture.componentInstance.dataSource.data[0])).toHaveLength(5);

    fixture.componentInstance.setSubcategoryPage(1, 2);
    fixture.detectChanges();
    expect(fixture.componentInstance.getPaginatedSubcategories(fixture.componentInstance.dataSource.data[0])).toHaveLength(2);
  });
