import Anthropic from '@anthropic-ai/sdk';
import { logWarning, logError } from '@/lib/error-logger';
import { AI_MODELS } from '@/lib/ai-models';

import { sniffMediaType } from '@/lib/media-type';

/** The image types the Claude API accepts. */
export const VISION_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export type VisionMediaType = (typeof VISION_MEDIA_TYPES)[number];

export class UnsupportedImageError extends Error {
  constructor() {
    super('image must be JPEG, PNG, WebP or GIF');
    this.name = 'UnsupportedImageError';
  }
}

/** The media type of base64 image data, read from its magic number. */
export function visionMediaType(base64: string): VisionMediaType {
  const head = Buffer.from(base64.slice(0, 64), 'base64');
  const t = sniffMediaType(head);
  if (!t || !(VISION_MEDIA_TYPES as readonly string[]).includes(t))
    throw new UnsupportedImageError();
  return t as VisionMediaType;
}

/**
 * Detected item from vision analysis
 */
export interface DetectedItem {
  name: string;
  category?: string;
  subCategory?: string;
  description?: string;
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

  /**
   * Detects multiple items in one image (open box, shelf, room).
   * `mediaType` defaults to the type the bytes actually are.
   */
  async analyzeContainerContents(
    imageData: string,
    mediaType: VisionMediaType = visionMediaType(imageData),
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
- description (one short sentence: make, model, size, colour, condition)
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
    "description": "Blue ceramic mug with a chipped handle",
    "quantity": 1,
    "estimatedValue": 25,
    "condition": "good",
    "features": ["blue", "ceramic", "handle"],
    "confidence": 0.9
  }
]`;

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

    // Extract structured data from response
    return this.extractStructuredData(response);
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
        description: typeof item.description === 'string' ? item.description : undefined,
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
    mediaType: VisionMediaType = visionMediaType(imageData)
  ): Promise<DetectedItem | null> {
    const prompt = `Identify the main item in this photo.

Return ONLY a JSON object (no markdown):
{
  "name": "specific item name",
  "category": "category",
  "estimatedValue": value_in_usd,
  "confidence": 0.0_to_1.0
}`;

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

    const items = this.extractStructuredData(response);
    return items[0] || null;
  }
}
