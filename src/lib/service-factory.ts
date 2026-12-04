import { db, Database } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { VisionService } from '@/services/vision';
import { HistoryService } from '@/services/history';
import { ItemCorrectionService } from '@/services/correction';
import { CategorizationService } from '@/services/categorization';
import { PhotoService, getPhotoService } from '@/services/photo';
import { SearchService } from '@/services/search';
import { SearchIndexService } from '@/services/search-index';
import { UndoService } from '@/services/undo';
import { ExportService } from '@/services/export';
import { AccountDeletionService } from '@/services/account-deletion';
import { ApiKeyService } from '@/services/api-key';
import { DuplicateDetectionService } from '@/services/duplicate-detection';
import { DuplicateMergeService } from '@/services/duplicate-merge';
import { BulkEditService } from '@/services/bulk-edit';
import { DocumentService } from '@/services/document';
import { CSVImportService } from '@/services/csv-import';
import { BackupService } from '@/services/backup';
import { OAuthService } from '@/services/oauth';

/**
 * Service Factory
 * Centralized dependency injection for services
 */
export class ServiceFactory {
  private static instance: ServiceFactory;
  private database: Database;

  private constructor() {
    this.database = db;
  }

  static getInstance(): ServiceFactory {
    if (!ServiceFactory.instance) {
      ServiceFactory.instance = new ServiceFactory();
    }
    return ServiceFactory.instance;
  }

  getInventoryService(): InventoryService {
    return new InventoryService(this.database);
  }

  getVisionService(): VisionService {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not set');
    }
    return new VisionService(apiKey);
  }

  getHistoryService(): HistoryService {
    return new HistoryService(this.database);
  }

  getCategorizationService(): CategorizationService {
    return new CategorizationService(this.database);
  }

  getItemCorrectionService(): ItemCorrectionService {
    return new ItemCorrectionService(this.database);
  }

  getPhotoService(): PhotoService {
    return getPhotoService();
  }

  getSearchService(): SearchService {
    return new SearchService(this.database);
  }

  getUndoService(): UndoService {
    return new UndoService(this.database);
  }

  getSearchIndexService(): SearchIndexService {
    return new SearchIndexService(this.database);
  }

  getExportService(): ExportService {
    return new ExportService(this.database);
  }

  getAccountDeletionService(): AccountDeletionService {
    return new AccountDeletionService(this.database);
  }

  getApiKeyService(): ApiKeyService {
    return new ApiKeyService(this.database);
  }

  getDuplicateDetectionService(): DuplicateDetectionService {
    return new DuplicateDetectionService(this.database);
  }

  getDuplicateMergeService(): DuplicateMergeService {
    return new DuplicateMergeService(this.database);
  }

  getBulkEditService(): BulkEditService {
    return new BulkEditService(this.database);
  }

  getDocumentService(): DocumentService {
    return new DocumentService(this.database);
  }

  getCSVImportService(): CSVImportService {
    return new CSVImportService(this.database);
  }

  getBackupService(): BackupService {
    return new BackupService(this.database);
  }

  getOAuthService(): OAuthService {
    return new OAuthService(this.database);
  }
}
