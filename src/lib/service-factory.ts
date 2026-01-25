import { db, Database } from '@/db/client';
import { InventoryService } from '@/services/inventory';
import { VisionService } from '@/services/vision';
import { ChatService } from '@/services/chat';
import { HistoryService } from '@/services/history';
import { MovingService } from '@/services/moving';
import { AnalyticsService } from '@/services/analytics';
import { DataCurrencyService } from '@/services/data-currency';
import { ValuationService } from '@/services/valuation';
import { InsuranceService } from '@/services/insurance';
import { CategorizationService } from '@/services/categorization';
import { ItemCorrectionService } from '@/services/correction';
import { SyncService, getSyncService } from '@/services/sync';
import { PhotoService, getPhotoService } from '@/services/photo';
import { ProjectsService } from '@/services/projects';
import { RecentItemsService } from '@/services/recent-items';
import { SearchService } from '@/services/search';
import { SearchIndexService } from '@/services/search-index';
import { StripeService } from '@/services/stripe';
import { UndoService } from '@/services/undo';
import { ExportService } from '@/services/export';
import { AccountDeletionService } from '@/services/account-deletion';
import { PDFReportService } from '@/services/pdf-report';
import { BluetoothService } from '@/services/bluetooth';
import { ApiKeyService } from '@/services/api-key';
import { HouseholdService } from '@/services/household';
import { IntegrationService } from '@/services/integration';
import { NfcService } from '@/services/nfc';
import { BarcodeService, getBarcodeService } from '@/services/barcode';
import { ProductLookupService, getProductLookupService } from '@/services/product-lookup';
import { DeepLinkService } from '@/services/deep-link';
import { PendingActionService } from '@/services/pending-action';
import { AiAnalyticsService } from '@/services/ai-analytics';
import { StorageUnitService } from '@/services/storage-unit';
import { ReconciliationService } from '@/services/reconciliation';
import { DuplicateDetectionService } from '@/services/duplicate-detection';
import { DuplicateMergeService } from '@/services/duplicate-merge';
import { SeedService } from '@/services/seed';
import { BulkEditService } from '@/services/bulk-edit';
import { DocumentService } from '@/services/document';
import { ConditionService } from '@/services/condition';
import { MoveDayChecklistService } from '@/services/move-day-checklist';
import { LoadingVerificationService } from '@/services/loading-verification';
import { CSVImportService } from '@/services/csv-import';
import { ArrivalVerificationService } from '@/services/arrival-verification';
import {
  PerformanceMonitoringService,
  getPerformanceMonitoringService,
} from '@/services/performance-monitoring';
import { ItemTemplateService } from '@/services/item-template';
import { LocationSuggestionService } from '@/services/location-suggestion';
import { ItemShareService } from '@/services/item-share';
import { AlertService } from '@/services/alert';
import { BackupService } from '@/services/backup';
import { PermissionService } from '@/services/permission';
import { CoverageGapService } from '@/services/coverage-gap';
import { TileService } from '@/services/tile';
import { PackingPlanService } from '@/services/packing-plan';
import { InventoryShareService } from '@/services/inventory-share';
import { OAuthService } from '@/services/oauth';
import { TruckRentalQuoteService } from '@/services/truck-rental-quote';
import { MovingLaborService } from '@/services/moving-labor';
import { FullserviceMoverQuoteService } from '@/services/fullservice-mover-quote';
import { AddressChangeChecklistService } from '@/services/address-change-checklist';
import { MovingInsuranceService } from '@/services/moving-insurance';
import { StorageFinderService } from '@/services/storage-finder';
import { HomeInsuranceQuoteService } from '@/services/home-insurance-quote';
import { TradeInService } from '@/services/trade-in';
import { AmazonProductService, getAmazonProductService } from '@/services/amazon-product';
import {
  PrinterMarketplaceService,
  getPrinterMarketplaceService,
} from '@/services/printer-marketplace';
import {
  TrackerMarketplaceService,
  getTrackerMarketplaceService,
} from '@/services/tracker-marketplace';
import { SiriShortcutsService } from '@/services/siri-shortcuts';
import { TrackerBatteryService } from '@/services/tracker-battery';
import { InventoryTemplateService } from '@/services/inventory-template';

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

  getCategorizationService(): CategorizationService {
    return new CategorizationService(this.database);
  }

  getItemCorrectionService(): ItemCorrectionService {
    return new ItemCorrectionService(this.database);
  }

  getSyncService(): SyncService {
    return getSyncService();
  }

  getPhotoService(): PhotoService {
    return getPhotoService();
  }

  getProjectsService(): ProjectsService {
    return new ProjectsService(this.database);
  }

  getRecentItemsService(): RecentItemsService {
    return new RecentItemsService(this.database);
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

  getStripeService(): StripeService {
    return new StripeService(this.database);
  }

  getExportService(): ExportService {
    return new ExportService(this.database);
  }

  getAccountDeletionService(): AccountDeletionService {
    return new AccountDeletionService(this.database);
  }

  getPDFReportService(): PDFReportService {
    return new PDFReportService(this.database);
  }

  getBluetoothService(): BluetoothService {
    return new BluetoothService(this.database);
  }

  getApiKeyService(): ApiKeyService {
    return new ApiKeyService(this.database);
  }

  getHouseholdService(): HouseholdService {
    return new HouseholdService(this.database);
  }

  getIntegrationService(): IntegrationService {
    return new IntegrationService(this.database);
  }

  getNfcService(): NfcService {
    return new NfcService(this.database);
  }

  getBarcodeService(): BarcodeService {
    return getBarcodeService();
  }

  getProductLookupService(): ProductLookupService {
    return getProductLookupService(this.database);
  }

  getDeepLinkService(): DeepLinkService {
    return new DeepLinkService(this.database);
  }

  getPendingActionService(): PendingActionService {
    return new PendingActionService(this.database);
  }

  getAiAnalyticsService(): AiAnalyticsService {
    return new AiAnalyticsService(this.database);
  }

  getStorageUnitService(): StorageUnitService {
    return new StorageUnitService(this.database);
  }

  getReconciliationService(): ReconciliationService {
    return new ReconciliationService(this.database);
  }

  getDuplicateDetectionService(): DuplicateDetectionService {
    return new DuplicateDetectionService(this.database);
  }

  getDuplicateMergeService(): DuplicateMergeService {
    return new DuplicateMergeService(this.database);
  }

  getSeedService(): SeedService {
    return new SeedService(this.database);
  }

  getBulkEditService(): BulkEditService {
    return new BulkEditService(this.database);
  }

  getDocumentService(): DocumentService {
    return new DocumentService(this.database);
  }

  getConditionService(): ConditionService {
    return new ConditionService(this.database);
  }

  getMoveDayChecklistService(): MoveDayChecklistService {
    return new MoveDayChecklistService(this.database);
  }

  getLoadingVerificationService(): LoadingVerificationService {
    return new LoadingVerificationService(this.database);
  }

  getCSVImportService(): CSVImportService {
    return new CSVImportService(this.database);
  }

  getArrivalVerificationService(): ArrivalVerificationService {
    return new ArrivalVerificationService(this.database);
  }

  getPerformanceMonitoringService(): PerformanceMonitoringService {
    return getPerformanceMonitoringService();
  }

  getItemTemplateService(): ItemTemplateService {
    return new ItemTemplateService(this.database);
  }

  getLocationSuggestionService(): LocationSuggestionService {
    return new LocationSuggestionService(this.database);
  }

  getItemShareService(): ItemShareService {
    return new ItemShareService(this.database);
  }

  getAlertService(): AlertService {
    return new AlertService(this.database);
  }

  getBackupService(): BackupService {
    return new BackupService(this.database);
  }

  getPermissionService(): PermissionService {
    return new PermissionService(this.database);
  }

  getCoverageGapService(): CoverageGapService {
    return new CoverageGapService(this.database);
  }

  getTileService(): TileService {
    return new TileService(this.database);
  }

  getPackingPlanService(): PackingPlanService {
    return new PackingPlanService(this.database);
  }

  getInventoryShareService(): InventoryShareService {
    return new InventoryShareService(this.database);
  }

  getOAuthService(): OAuthService {
    return new OAuthService(this.database);
  }

  getTruckRentalQuoteService(): TruckRentalQuoteService {
    return new TruckRentalQuoteService(this.database);
  }

  getMovingLaborService(): MovingLaborService {
    return new MovingLaborService(this.database);
  }

  getFullserviceMoverQuoteService(): FullserviceMoverQuoteService {
    return new FullserviceMoverQuoteService(this.database);
  }

  getAddressChangeChecklistService(): AddressChangeChecklistService {
    return new AddressChangeChecklistService(this.database);
  }

  getMovingInsuranceService(): MovingInsuranceService {
    return new MovingInsuranceService(this.database);
  }

  getStorageFinderService(): StorageFinderService {
    return new StorageFinderService(this.database);
  }

  getHomeInsuranceQuoteService(): HomeInsuranceQuoteService {
    return new HomeInsuranceQuoteService(this.database);
  }

  getTradeInService(): TradeInService {
    return new TradeInService(this.database);
  }

  getAmazonProductService(): AmazonProductService {
    return getAmazonProductService(this.database);
  }

  getPrinterMarketplaceService(): PrinterMarketplaceService {
    return getPrinterMarketplaceService(this.database);
  }

  getTrackerMarketplaceService(): TrackerMarketplaceService {
    return getTrackerMarketplaceService(this.database);
  }

  getSiriShortcutsService(): SiriShortcutsService {
    return new SiriShortcutsService(this.database);
  }

  getTrackerBatteryService(): TrackerBatteryService {
    return new TrackerBatteryService(this.database);
  }

  getInventoryTemplateService(): InventoryTemplateService {
    return new InventoryTemplateService(this.database);
  }
}
