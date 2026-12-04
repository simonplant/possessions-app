import Anthropic from '@anthropic-ai/sdk';
import { logWarning, logError } from '@/lib/error-logger';
import { getPerformanceMonitoringService } from '@/services/performance-monitoring';
import { AI_MODELS } from '@/lib/ai-models';

import { OcrExtractedData } from '@/db/schema';

/**
 * Detected item from vision analysis
 */
export interface DetectedItem {
  name: string;
  category?: string;
  subCategory?: string;
  quantity?: number;
  estimatedValue?: number;
  condition?: string;
  features?: string[];
  confidence?: number;
}

/**
 * Vision Service
 * Extracts items and metadata from images using Claude Vision API
 * Phase 1 Enhancement: Batch container capture with multi-item detection
 */
export class VisionService {
  private client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey });
  }

  async analyzeImage(
    imageData: string,
    prompt?: string,
    mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg'
  ): Promise<Anthropic.Message> {
    const defaultPrompt = `Analyze this image and extract information about any items or possessions visible.
    For each item, provide:
    - name
    - category (e.g., furniture, electronics, clothing, kitchenware)
    - estimated value range
    - notable features or condition
    - quantity if multiple items

    Return the data as a structured JSON array.`;

    const perfService = getPerformanceMonitoringService();
    const stopTimer = perfService.startTimer('ai');

    try {
      const response = await this.client.messages.create({
        model: AI_MODELS.VISION,
        thinking: { type: 'between_tools' },
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: imageData,
                },
              },
              {
                type: 'text',
                text: prompt || defaultPrompt,
              },
            ],
          },
        ],
      });

      stopTimer();
      return response;
    } catch (error) {
      stopTimer();
      throw error;
    }
  }

  async bulkAnalyzeImages(images: string[]): Promise<Anthropic.Message[]> {
    return Promise.all(images.map((img) => this.analyzeImage(img)));
  }

  /**
   * PHASE 1: Analyze container contents from a single photo
   * Detects multiple items in one image (open box, shelf, room, etc.)
   *
   * Returns structured array of detected items ready for batch creation
   */
  async analyzeContainerContents(
    imageData: string,
    mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg',
    context?: {
      containerType?: string;
      location?: string;
      hint?: string;
    }
  ): Promise<DetectedItem[]> {
    const prompt = `Analyze this photo of ${context?.containerType || 'container contents'} ${context?.location ? `in ${context?.location}` : ''}.

Your task: Identify EVERY distinct item visible in the image.

For each item, extract:
- name (be specific, e.g., "Blue ceramic coffee mug" not just "mug")
- category (e.g., kitchenware, electronics, clothing, tools, books, toys)
- subCategory (more specific, e.g., "drinkware", "laptop", "t-shirt")
- quantity (count identical/similar items)
- estimatedValue (in USD, be realistic)
- condition (new, excellent, good, fair, poor)
- features (array of notable characteristics, colors, brands, materials)
- confidence (0.0-1.0, how certain you are this item is correctly identified)

${context?.hint ? `Hint: ${context.hint}` : ''}

IMPORTANT:
- List EVERY item you can identify, even partially visible ones
- If you see multiples of the same item, increase quantity rather than listing separately
- Be generous with identification - it's better to over-identify than miss items
- Mark low confidence (< 0.5) if uncertain

Return ONLY a valid JSON array of items, no markdown, no explanation:
[
  {
    "name": "Item name",
    "category": "category",
    "subCategory": "subcategory",
    "quantity": 1,
    "estimatedValue": 25,
    "condition": "good",
    "features": ["blue", "ceramic", "handle"],
    "confidence": 0.9
  }
]`;

    const perfService = getPerformanceMonitoringService();
    const stopTimer = perfService.startTimer('ai');

    try {
      const response = await this.client.messages.create({
        model: AI_MODELS.VISION,
        thinking: { type: 'between_tools' },
        max_tokens: 4096,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: imageData,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      });

      stopTimer();

      // Extract structured data from response
      return this.extractStructuredData(response);
    } catch (error) {
      stopTimer();
      throw error;
    }
  }

  /**
   * Parse Claude's response into structured DetectedItem array
   * Handles both JSON and text responses, extracting the data
   */
  extractStructuredData(response: Anthropic.Message): DetectedItem[] {
    try {
      const firstBlock = response.content[0];
      if (firstBlock.type !== 'text') {
        logWarning('First content block is not text', {
          componentName: 'VisionService',
          metadata: { type: firstBlock.type },
        });
        return [];
      }
      const content = firstBlock.text;

      // Try to extract JSON from response (may be wrapped in markdown)
      // First try array format, then single object format
      const arrayMatch = content.match(/\[[\s\S]*\]/);
      const objectMatch = !arrayMatch ? content.match(/\{[\s\S]*\}/) : null;

      if (!arrayMatch && !objectMatch) {
        logWarning('No JSON found in vision response', {
          componentName: 'VisionService',
          metadata: { contentLength: content.length },
        });
        return [];
      }

      const parsed = arrayMatch ? JSON.parse(arrayMatch[0]) : [JSON.parse(objectMatch![0])];

      // Validate and normalize the data
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return parsed.map((item: any) => ({
        name: item.name || 'Unknown Item',
        category: item.category,
        subCategory: item.subCategory || item.sub_category,
        quantity: item.quantity || 1,
        estimatedValue: item.estimatedValue || item.estimated_value || item.value,
        condition: item.condition,
        features: Array.isArray(item.features) ? item.features : [],
        confidence: item.confidence || 0.7,
      }));
    } catch (error) {
      const firstBlock = response.content[0];
      logError(error, {
        componentName: 'VisionService',
        userAction: 'extractStructuredData',
        metadata: {
          responseContent: firstBlock.type === 'text' ? firstBlock.text.slice(0, 500) : undefined,
        },
      });
      return [];
    }
  }

  /**
   * Quick photo-first item creation
   * Single item extraction with minimal prompting for fast capture
   */
  async quickItemCapture(
    imageData: string,
    mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg'
  ): Promise<DetectedItem | null> {
    const prompt = `Identify the main item in this photo.

Return ONLY a JSON object (no markdown):
{
  "name": "specific item name",
  "category": "category",
  "estimatedValue": value_in_usd,
  "confidence": 0.0_to_1.0
}`;

    const perfService = getPerformanceMonitoringService();
    const stopTimer = perfService.startTimer('ai');

    try {
      const response = await this.client.messages.create({
        model: AI_MODELS.VISION,
        thinking: { type: 'between_tools' },
        max_tokens: 512,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: imageData,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      });

      stopTimer();

      const items = this.extractStructuredData(response);
      return items[0] || null;
    } catch (error) {
      stopTimer();
      throw error;
    }
  }

  /**
   * Extract OCR data from receipt, warranty, or invoice images
   * Returns purchase date, store name, amount, and other relevant data
   */
  async extractReceiptData(
    imageData: string,
    mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' = 'image/jpeg',
    documentType?: string
  ): Promise<OcrExtractedData> {
    const typeHint =
      documentType === 'warranty'
        ? 'This is a warranty document. Look for warranty period, expiration date, and coverage details.'
        : documentType === 'manual'
          ? 'This is a product manual. Look for product name, model number, and key specifications.'
          : 'This is a receipt or invoice. Look for purchase information.';

    const prompt = `Analyze this document and extract relevant purchase/warranty information.

${typeHint}

Extract the following information if present:
- purchaseDate: Date of purchase (ISO 8601 format: YYYY-MM-DD)
- storeName: Name of the store/retailer/vendor
- amount: Total amount paid (number only, no currency symbol)
- currency: Currency code (e.g., USD, EUR, GBP)
- warrantyExpiry: Warranty expiration date if mentioned (ISO 8601 format: YYYY-MM-DD)
- rawText: Key text from the document (summary, max 500 chars)

Return ONLY a valid JSON object with the fields you can extract. Use null for fields you cannot determine.
Example:
{
  "purchaseDate": "2024-01-15",
  "storeName": "Best Buy",
  "amount": 299.99,
  "currency": "USD",
  "warrantyExpiry": "2026-01-15",
  "rawText": "Order #12345...",
  "confidence": 0.85
}`;

    const perfService = getPerformanceMonitoringService();
    const stopTimer = perfService.startTimer('ai');

    try {
      const response = await this.client.messages.create({
        model: AI_MODELS.VISION,
        thinking: { type: 'between_tools' },
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: imageData,
                },
              },
              {
                type: 'text',
                text: prompt,
              },
            ],
          },
        ],
      });

      stopTimer();

      const firstBlock = response.content[0];
      if (firstBlock.type !== 'text') {
        return { confidence: 0 };
      }

      const content = firstBlock.text;

      // Try to extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        logWarning('No JSON object found in OCR response', {
          componentName: 'VisionService',
          metadata: { contentLength: content.length },
        });
        return { confidence: 0 };
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        purchaseDate: parsed.purchaseDate || undefined,
        storeName: parsed.storeName || undefined,
        amount: typeof parsed.amount === 'number' ? parsed.amount : undefined,
        currency: parsed.currency || undefined,
        warrantyExpiry: parsed.warrantyExpiry || undefined,
        rawText: parsed.rawText || undefined,
        confidence: parsed.confidence || 0.5,
      };
    } catch (error) {
      stopTimer();
      logError(error, {
        componentName: 'VisionService',
        userAction: 'extractReceiptData',
      });
      return { confidence: 0 };
    }
  }
}
