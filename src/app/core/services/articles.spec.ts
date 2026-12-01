import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../config/api.config';
import { ArticleImportPreviewPage, ArticleImportResolutionSelection } from '../models/article-import.model';
import { ArticleService } from './articles';

describe('ArticleService import/export', () => {
  let service: ArticleService;
  let httpMock: HttpTestingController;
  const baseUrl = API_URL + '/Articles';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ArticleService
      ]
    });
    service = TestBed.inject(ArticleService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('downloads the import template as a Blob response', () => {
    const file = new Blob(['template']);
    let received: Blob | null | undefined;

    service.downloadImportTemplate(10).subscribe(response => received = response.body);

    const request = httpMock.expectOne(baseUrl + '/import-template/10');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(file);

    expect(received).toBe(file);
  });

  it('exports articles from the selected inventory as a Blob response', () => {
    const file = new Blob(['export']);
    let received: Blob | null | undefined;

    service.exportArticles(10).subscribe(response => received = response.body);

    const request = httpMock.expectOne(baseUrl + '/export/10');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(file);

    expect(received).toBe(file);
  });

  it('uploads the selected XLSX as multipart form data', () => {
    const file = new File(['xlsx'], 'articulos.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const preview = { batchId: 'batch-1' } as ArticleImportPreviewPage;
    let received: ArticleImportPreviewPage | undefined;

    service.uploadImportBatch(10, file, 2, 20).subscribe(result => received = result);

    const request = httpMock.expectOne(
      baseUrl + '/import-batches/10?page=2&pageSize=20'
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    const uploadedFile = (request.request.body as FormData).get('file');
    expect(uploadedFile).toBeInstanceOf(File);
    expect((uploadedFile as File).name).toBe(file.name);
    expect((uploadedFile as File).type).toBe(file.type);
    request.flush(preview);

    expect(received).toEqual(preview);
  });

  it('loads a paginated batch preview', () => {
    const preview = { batchId: 'batch-1', page: 3 } as ArticleImportPreviewPage;
    let received: ArticleImportPreviewPage | undefined;

    service.getImportBatchPreview('batch-1', 3, 50).subscribe(result => received = result);

    const request = httpMock.expectOne(
      baseUrl + '/import-batches/batch-1?page=3&pageSize=50'
    );
    expect(request.request.method).toBe('GET');
    request.flush(preview);

    expect(received).toEqual(preview);
  });

  it('persists selected reference resolutions in the import batch', () => {
    const selections: ArticleImportResolutionSelection[] = [
      {
        rowNumber: 2,
        referenceType: 'category',
        submittedValue: 'Tecnología / Equipos',
        action: 'select_existing',
        selectedId: 101
      }
    ];
    const preview = { batchId: 'batch-1' } as ArticleImportPreviewPage;
    let received: ArticleImportPreviewPage | undefined;

    service.saveImportBatchResolutions('batch-1', selections, 1, 50)
      .subscribe(result => received = result);

    const request = httpMock.expectOne(
      baseUrl + '/import-batches/batch-1/resolutions?page=1&pageSize=50'
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ resolutions: selections });
    request.flush(preview);

    expect(received).toEqual(preview);
  });

  it('confirms an analyzed article batch and returns its committed result', () => {
    const result = {
      batchId: 'batch-1',
      committedAtUtc: '2026-12-01T17:00:00Z',
      createdArticles: 3,
      createdSeries: 5,
      createdCategories: 1,
      createdBrands: 1,
      createdParameters: 2,
      articles: [{ id: 10, code: 'ART-001', name: 'Portátil' }],
      wasAlreadyCommitted: false
    };
    let received: unknown;

    service.commitImportBatch('batch-1').subscribe(value => received = value);

    const request = httpMock.expectOne(baseUrl + '/import-batches/batch-1/commit');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    request.flush(result);

    expect(received).toEqual(result);
  });

  it('cancels a pending import batch', () => {
    service.cancelImportBatch('batch-1').subscribe();

    const request = httpMock.expectOne(baseUrl + '/import-batches/batch-1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
  });
});
