export interface ArticleImportDiagnostic {
  severity: 'error' | 'blocking' | 'warning' | string;
  code: string;
  field: string;
  message: string;
  rowNumber?: number | null;
}

export interface ArticleImportReferenceCandidate {
  id: number;
  displayValue: string;
  contextValue?: string | null;
}

export interface ArticleImportReferencePreview {
  referenceType: string;
  submittedValue: string;
  status: string;
  resolvedId?: number | null;
  matchedValue?: string | null;
  suggestions: string[];
  candidates?: ArticleImportReferenceCandidate[] | null;
  templateCandidates?: ArticleImportReferenceCandidate[] | null;
  resolutionAction?: string | null;
  templateId?: number | null;
  trackingMode?: string | null;
  categoryCreationMode?: 'scratch' | 'template' | null;
  isReturnable?: boolean | null;
}

export interface ArticleImportPreviewRow {
  rowNumber: number;
  code: string;
  name: string;
  status: 'ready' | 'needs_review' | 'blocked' | 'invalid' | string;
  issues: ArticleImportDiagnostic[];
  references: ArticleImportReferencePreview[];
}

export interface ArticleImportSummary {
  totalArticles: number;
  totalSeries: number;
  readyRows: number;
  reviewRows: number;
  blockedRows: number;
  invalidRows: number;
  warningCount: number;
  errorCount: number;
}

export interface ArticleImportPreviewPage {
  batchId: string;
  status: string;
  inventoryId: number;
  originalFileName: string;
  createdAtUtc: string;
  expiresAtUtc: string;
  canManageMasterCatalog: boolean;
  reusedExistingBatch: boolean;
  summary: ArticleImportSummary;
  page: number;
  pageSize: number;
  totalPages: number;
  articles: ArticleImportPreviewRow[];
  globalDiagnostics: ArticleImportDiagnostic[];
}

export interface ArticleImportResolutionSelection {
  rowNumber: number;
  referenceType: string;
  submittedValue: string;
  action: 'select_existing' | 'create_new';
  selectedId?: number;
  templateId?: number;
  categoryCreationMode?: 'scratch' | 'template';
  isReturnable?: boolean;
}

export interface SaveArticleImportResolutionsRequest {
  resolutions: ArticleImportResolutionSelection[];
}

export interface ArticleImportCommittedArticle {
  id: number;
  code: string;
  name: string;
}

export interface ArticleImportCommitResult {
  batchId: string;
  committedAtUtc: string;
  createdArticles: number;
  createdSeries: number;
  createdCategories: number;
  createdBrands: number;
  createdParameters: number;
  articles: ArticleImportCommittedArticle[];
  wasAlreadyCommitted: boolean;
}
