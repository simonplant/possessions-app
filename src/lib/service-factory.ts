import { db, Database } from '@/db/client';
import { VisionService } from '@/services/vision';
import { CategorizationService } from '@/services/categorization';
import { SearchService } from '@/services/search';
import { ExportService } from '@/services/export';
import { AccountDeletionService } from '@/services/account-deletion';
import { ApiKeyService } from '@/services/api-key';
import { OAuthService } from '@/services/oauth';

/**
 * Service Factory
 * Centralized dependency injection for services. Inventory writes and reads live in src/domain.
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

  getVisionService(): VisionService {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not set');
    }
    return new VisionService(apiKey);
  }

  getCategorizationService(): CategorizationService {
    return new CategorizationService(this.database);
  }

  getSearchService(): SearchService {
    return new SearchService(this.database);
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

  getOAuthService(): OAuthService {
    return new OAuthService(this.database);
  }
}
