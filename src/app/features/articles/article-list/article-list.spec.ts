import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { ArticleListComponent } from './article-list';
import { ArticleService } from '../../../core/services/articles';
import { CategoryService } from '../../../core/services/category';
import { BrandService } from '../../../core/services/brands';
import { UserPreferencesService } from '../../../core/services/user-preferences';

describe('ArticleListComponent', () => {
  it('creates and loads an empty catalog', async () => {
    await TestBed.configureTestingModule({
      imports: [ArticleListComponent],
      providers: [
        { provide: ArticleService, useValue: {getArticles: () => of([])} },
        { provide: CategoryService, useValue: {getCategories: () => of([])} },
        { provide: BrandService, useValue: {getBrands: () => of([])} },
        { provide: MatDialog, useValue: {open: () => ({afterClosed: () => of(false)})} },
        { provide: UserPreferencesService, useValue: { currentPreferences: () => null } },
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(ArticleListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance).toBeTruthy();
    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.componentInstance.dataSource).toEqual([]);
  });
});
