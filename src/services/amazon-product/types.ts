/**
 * Amazon Product Service Types
 *
 * Type definitions for Amazon Product Advertising API (PA-API 5.0) integration.
 * These types model the API responses and internal data structures.
 */

/**
 * Amazon PA-API configuration
 */
export interface AmazonApiConfig {
  accessKey: string;
  secretKey: string;
  partnerTag: string;
  region: 'us-east-1' | 'us-west-2' | 'eu-west-1' | 'ap-northeast-1';
  host: string;
}

/**
 * Rate limit state for API calls
 */
export interface RateLimitState {
  failures: number;
  backoffUntil: number;
  baseBackoffMs: number;
}

/**
 * Amazon product lookup result
 */
export interface AmazonLookupResult {
  success: boolean;
  product?: AmazonProductInfo;
  error?: string;
  lookupTimeMs: number;
  cached?: boolean;
}

/**
 * Amazon product information (simplified for app use)
 */
export interface AmazonProductInfo {
  asin: string;
  title: string;
  brand?: string;
  category?: string;
  subCategory?: string;
  imageUrl?: string;
  detailPageUrl: string;
  currentPrice?: number;
  listPrice?: number;
  currency: string;
  availability?: string;
  isPrime: boolean;
  rating?: number;
  reviewCount?: number;
  features?: string[];
  description?: string;
}

/**
 * Amazon search parameters
 */
export interface AmazonSearchParams {
  keywords: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'newest';
  limit?: number;
}

/**
 * Amazon search result
 */
export interface AmazonSearchResult {
  success: boolean;
  products: AmazonProductInfo[];
  totalResults?: number;
  error?: string;
  searchTimeMs: number;
}

/**
 * Item-to-Amazon match result
 */
export interface AmazonMatchResult {
  success: boolean;
  match?: AmazonProductInfo;
  confidence: number;
  matchType: 'upc' | 'name' | 'ai_suggestion' | 'none';
  alternatives?: AmazonProductInfo[];
  error?: string;
}

/**
 * Buy Again action context
 */
export interface BuyAgainContext {
  itemId: string;
  itemName: string;
  asin?: string;
  affiliateUrl: string;
  currentPrice?: number;
  lastPurchasePrice?: number;
  priceDifference?: number;
}

/**
 * PA-API 5.0 Request structures (partial, for our use cases)
 */
export interface PaApiRequest {
  PartnerTag: string;
  PartnerType: 'Associates';
  Marketplace: string;
}

export interface GetItemsRequest extends PaApiRequest {
  ItemIds: string[];
  Resources: string[];
}

export interface SearchItemsRequest extends PaApiRequest {
  Keywords: string;
  SearchIndex?: string;
  Brand?: string;
  MinPrice?: number;
  MaxPrice?: number;
  SortBy?: string;
  ItemCount?: number;
  Resources: string[];
}

/**
 * PA-API 5.0 Response structures (partial, for our use cases)
 */
export interface PaApiItemResponse {
  ASIN: string;
  DetailPageURL?: string;
  ItemInfo?: {
    Title?: { DisplayValue: string };
    ByLineInfo?: {
      Brand?: { DisplayValue: string };
      Manufacturer?: { DisplayValue: string };
    };
    Features?: { DisplayValues: string[] };
    ProductInfo?: {
      ItemDimensions?: {
        Height?: { DisplayValue: number; Unit: string };
        Length?: { DisplayValue: number; Unit: string };
        Width?: { DisplayValue: number; Unit: string };
        Weight?: { DisplayValue: number; Unit: string };
      };
    };
    ContentInfo?: {
      Edition?: { DisplayValue: string };
    };
    ExternalIds?: {
      UPCs?: { DisplayValues: string[] };
      EANs?: { DisplayValues: string[] };
      ISBNs?: { DisplayValues: string[] };
    };
    Classifications?: {
      Binding?: { DisplayValue: string };
      ProductGroup?: { DisplayValue: string };
    };
  };
  BrowseNodeInfo?: {
    BrowseNodes?: Array<{
      Id: string;
      DisplayName: string;
      Ancestor?: {
        Id: string;
        DisplayName: string;
      };
    }>;
  };
  Images?: {
    Primary?: {
      Small?: { URL: string };
      Medium?: { URL: string };
      Large?: { URL: string };
    };
  };
  Offers?: {
    Listings?: Array<{
      Price?: {
        Amount: number;
        Currency: string;
        DisplayAmount: string;
      };
      SavingBasis?: {
        Amount: number;
        Currency: string;
      };
      Availability?: {
        Message: string;
        Type: string;
      };
      DeliveryInfo?: {
        IsPrimeEligible: boolean;
      };
      Condition?: {
        Value: string;
      };
      MerchantInfo?: {
        Name: string;
      };
    }>;
    Summaries?: Array<{
      LowestPrice?: {
        Amount: number;
        Currency: string;
      };
      HighestPrice?: {
        Amount: number;
        Currency: string;
      };
      Condition?: {
        Value: string;
      };
    }>;
  };
  CustomerReviews?: {
    Count: number;
    StarRating?: {
      Value: number;
    };
  };
  ParentASIN?: string;
  VariationAttributes?: Array<{
    Name: string;
    Value: string;
  }>;
}

export interface PaApiSearchResponse {
  SearchResult?: {
    Items?: PaApiItemResponse[];
    TotalResultCount?: number;
  };
  Errors?: Array<{
    Code: string;
    Message: string;
  }>;
}

export interface PaApiGetItemsResponse {
  ItemsResult?: {
    Items?: PaApiItemResponse[];
  };
  Errors?: Array<{
    Code: string;
    Message: string;
  }>;
}
