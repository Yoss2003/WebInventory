import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Article } from '../models/article.model';
import { API_URL } from '../config/api.config';
import type {
  ArticleImportCommitResult,
  ArticleImportPreviewPage,
  ArticleImportResolutionSelection
} from '../models/article-import.model';

@Injectable({ providedIn: 'root' })
export class ArticleService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${ API_URL }/Articles`;

  downloadImportTemplate(inventoryId: number): Observable<HttpResponse<Blob>> {
    return this.http.get(this.apiUrl + '/import-template/' + inventoryId, {
      observe: 'response',
      responseType: 'blob'
    });
  }

  exportArticles(inventoryId: number): Observable<HttpResponse<Blob>> {
    return this.http.get(this.apiUrl + '/export/' + inventoryId, {
      observe: 'response',
      responseType: 'blob'
    });
  }

  uploadImportBatch(
    inventoryId: number,
    file: File,
    page = 1,
    pageSize = 50
  ): Observable<ArticleImportPreviewPage> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<ArticleImportPreviewPage>(
      this.apiUrl + '/import-batches/' + inventoryId + '?page=' + page + '&pageSize=' + pageSize,
      form
    );
  }

  getImportBatchPreview(
    batchId: string,
    page = 1,
    pageSize = 50
  ): Observable<ArticleImportPreviewPage> {
    return this.http.get<ArticleImportPreviewPage>(
      this.apiUrl + '/import-batches/' + encodeURIComponent(batchId) + '?page=' + page + '&pageSize=' + pageSize
    );
  }

  saveImportBatchResolutions(
    batchId: string,
    resolutions: ArticleImportResolutionSelection[],
    page = 1,
    pageSize = 50
  ): Observable<ArticleImportPreviewPage> {
    return this.http.post<ArticleImportPreviewPage>(
      this.apiUrl + '/import-batches/' + encodeURIComponent(batchId) + '/resolutions?page=' + page + '&pageSize=' + pageSize,
      { resolutions }
    );
  }

  cancelImportBatch(batchId: string): Observable<void> {
    return this.http.delete<void>(
      this.apiUrl + '/import-batches/' + encodeURIComponent(batchId)
    );
  }

  commitImportBatch(batchId: string): Observable<ArticleImportCommitResult> {
    return this.http.post<ArticleImportCommitResult>(
      this.apiUrl + '/import-batches/' + encodeURIComponent(batchId) + '/commit',
      null
    );
  }

  getArticles(): Observable<Article[]> {
    return this.http.get<Article[]>(this.apiUrl);
  }

  getArticle(id: number): Observable<Article> {
    return this.http.get<Article>(`${this.apiUrl}/${id}`);
  }

  createArticle(article: Partial<Article>): Observable<Article> {
    return this.http.post<Article>(this.apiUrl, article);
  }

  updateArticle(article: Partial<Article> & { id: number }): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/${article.id}`, article);
  }

  deleteArticle(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  uploadMedia(id: number, photo?: File | null, voucher?: File | null): Observable<void> {
    const form = new FormData();
    if (photo) form.append('photo', photo, photo.name);
    if (voucher) form.append('voucher', voucher, voucher.name);
    return this.http.post<void>(`${this.apiUrl}/${id}/media`, form);
  }

  deleteMedia(id: number, kind: 'photo' | 'voucher'): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}/media/${kind}`);
  }

  getMedia(id: number, kind: 'photo' | 'voucher'): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/media/${kind}`, { responseType: 'blob' });
  }
}
