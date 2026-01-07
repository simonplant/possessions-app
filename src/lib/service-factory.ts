import { db, Database } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { VisionService } from '@/services/vision';
import { ChatService } from '@/services/chat';
import { SearchService } from '@/services/search';
import { HistoryService } from '@/services/history';
import { MovingService } from '@/services/moving';
import { AnalyticsService } from '@/services/analytics';
import { DataCurrencyService } from '@/services/data-currency';
import { ValuationService } from '@/services/valuation';
import { InsuranceService } from '@/services/insurance';

/**
 * Service Factory
 * Centralized dependency injection for services
 * Follows the monolith architecture with clear service boundaries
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

  getChatService(): ChatService {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not set');
    }
    return new ChatService(this.database, apiKey);
  }

  getSearchService(): SearchService {
    return new SearchService(this.database);
  }

  getHistoryService(): HistoryService {
    return new HistoryService(this.database);
  }

  getMovingService(): MovingService {
    return new MovingService(this.database);
  }

  getAnalyticsService(): AnalyticsService {
    return new AnalyticsService(this.database);
  }

  getDataCurrencyService(): DataCurrencyService {
    return new DataCurrencyService(this.database);
  }

  getValuationService(): ValuationService {
    return new ValuationService(this.database);
  }

  getInsuranceService(): InsuranceService {
    return new InsuranceService(this.database);
  }
}
