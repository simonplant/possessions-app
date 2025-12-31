import Anthropic from '@anthropic-ai/sdk';

/**
 * Vision Service
 * Extracts items and metadata from images using Claude Vision API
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
  ): Promise<any> {
    const defaultPrompt = `Analyze this image and extract information about any items or possessions visible.
    For each item, provide:
    - name
    - category (e.g., furniture, electronics, clothing, kitchenware)
    - estimated value range
    - notable features or condition
    - quantity if multiple items

    Return the data as a structured JSON array.`;

    const response = await this.client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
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

    return response;
  }

  async bulkAnalyzeImages(images: string[]): Promise<any[]> {
    return Promise.all(images.map(img => this.analyzeImage(img)));
  }
}
