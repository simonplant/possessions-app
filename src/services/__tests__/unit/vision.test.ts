import { VisionService } from '@/services/vision';
import Anthropic from '@anthropic-ai/sdk';

// Mock the error logger
jest.mock('@/lib/error-logger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
}));

// Mock the Anthropic SDK
jest.mock('@anthropic-ai/sdk', () => {
  return jest.fn().mockImplementation(() => ({
    messages: {
      create: jest.fn(),
    },
  }));
});

import { logError, logWarning } from '@/lib/error-logger';

// Helper to create mock text block
function createTextBlock(text: string): Anthropic.TextBlock {
  return {
    type: 'text',
    text,
    citations: null,
  } as Anthropic.TextBlock;
}

// Helper to create mock usage
function createUsage(inputTokens: number, outputTokens: number): Anthropic.Usage {
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation: null,
    server_tool_use: null,
    service_tier: null,
  } as unknown as Anthropic.Usage;
}

describe('VisionService', () => {
  let service: VisionService;
  let mockCreate: jest.Mock;

  const validBase64Image =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  const mockSuccessResponse: Anthropic.Message = {
    id: 'msg_test123',
    type: 'message',
    role: 'assistant',
    content: [
      createTextBlock(
        JSON.stringify([
          {
            name: 'Blue Coffee Mug',
            category: 'kitchenware',
            subCategory: 'drinkware',
            quantity: 1,
            estimatedValue: 15,
            condition: 'good',
            features: ['blue', 'ceramic', 'handle'],
            confidence: 0.95,
          },
        ])
      ),
    ],
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(100, 50),
  };

  const mockMultiItemResponse: Anthropic.Message = {
    id: 'msg_test456',
    type: 'message',
    role: 'assistant',
    content: [
      createTextBlock(
        JSON.stringify([
          {
            name: 'MacBook Pro',
            category: 'electronics',
            subCategory: 'laptop',
            quantity: 1,
            estimatedValue: 1500,
            condition: 'excellent',
            features: ['silver', 'Apple', '14-inch'],
            confidence: 0.98,
          },
          {
            name: 'Wireless Mouse',
            category: 'electronics',
            subCategory: 'accessories',
            quantity: 1,
            estimatedValue: 50,
            condition: 'good',
            features: ['black', 'Logitech'],
            confidence: 0.85,
          },
        ])
      ),
    ],
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(150, 100),
  };

  // mockSingleItemResponse available if needed for single-item tests
  const _mockSingleItemResponse: Anthropic.Message = {
    id: 'msg_test789',
    type: 'message',
    role: 'assistant',
    content: [
      createTextBlock(
        JSON.stringify({
          name: 'Vintage Lamp',
          category: 'lighting',
          estimatedValue: 75,
          confidence: 0.88,
        })
      ),
    ],
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: createUsage(80, 30),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new VisionService('test-api-key');
    mockCreate = (service as unknown as { client: { messages: { create: jest.Mock } } }).client
      .messages.create;
  });

  describe('constructor', () => {
    it('should create an Anthropic client with the provided API key', () => {
      expect(Anthropic).toHaveBeenCalledWith({ apiKey: 'test-api-key' });
    });

    it('should handle empty API key', () => {
      const emptyKeyService = new VisionService('');
      expect(Anthropic).toHaveBeenCalledWith({ apiKey: '' });
      expect(emptyKeyService).toBeDefined();
    });
  });

  describe('analyzeContainerContents', () => {
    describe('happy path', () => {
      it('should detect multiple items in a container', async () => {
        mockCreate.mockResolvedValueOnce(mockMultiItemResponse);

        const result = await service.analyzeContainerContents(validBase64Image);

        expect(result).toHaveLength(2);
        expect(result[0].name).toBe('MacBook Pro');
        expect(result[1].name).toBe('Wireless Mouse');
      });

      it('should use provided context in prompt', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeContainerContents(validBase64Image, 'image/jpeg', {
          containerType: 'moving box',
          location: 'living room',
          hint: 'Contains electronics',
        });

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    type: 'text',
                    text: expect.stringContaining('moving box'),
                  }),
                ]),
              },
            ],
          })
        );
      });

      it('should include location in prompt when provided', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeContainerContents(validBase64Image, 'image/jpeg', {
          location: 'garage',
        });

        const callArgs = mockCreate.mock.calls[0][0];
        const textContent = callArgs.messages[0].content.find(
          (c: { type: string }) => c.type === 'text'
        );
        expect(textContent.text).toContain('garage');
      });

      it('should include hint in prompt when provided', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeContainerContents(validBase64Image, 'image/jpeg', {
          hint: 'Kitchen items only',
        });

        const callArgs = mockCreate.mock.calls[0][0];
        const textContent = callArgs.messages[0].content.find(
          (c: { type: string }) => c.type === 'text'
        );
        expect(textContent.text).toContain('Kitchen items only');
      });

      it('should handle different media types', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeContainerContents(validBase64Image, 'image/png');

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    source: expect.objectContaining({
                      media_type: 'image/png',
                    }),
                  }),
                ]),
              },
            ],
          })
        );
      });

      it('should use higher max_tokens for container analysis', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeContainerContents(validBase64Image);

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            max_tokens: 4096,
          })
        );
      });
    });

    describe('error handling', () => {
      it('should propagate API errors', async () => {
        const apiError = new Error('API unavailable');
        mockCreate.mockRejectedValueOnce(apiError);

        await expect(service.analyzeContainerContents(validBase64Image)).rejects.toThrow(
          'API unavailable'
        );
      });
    });
  });

  describe('extractStructuredData', () => {
    describe('happy path', () => {
      it('should extract items from valid JSON response', () => {
        const result = service.extractStructuredData(mockSuccessResponse);

        expect(result).toHaveLength(1);
        expect(result[0]).toEqual({
          name: 'Blue Coffee Mug',
          category: 'kitchenware',
          subCategory: 'drinkware',
          quantity: 1,
          estimatedValue: 15,
          condition: 'good',
          features: ['blue', 'ceramic', 'handle'],
          confidence: 0.95,
        });
      });

      it('should extract multiple items', () => {
        const result = service.extractStructuredData(mockMultiItemResponse);

        expect(result).toHaveLength(2);
        expect(result[0].name).toBe('MacBook Pro');
        expect(result[1].name).toBe('Wireless Mouse');
      });

      it('should handle JSON wrapped in markdown code blocks', () => {
        const markdownResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('```json\n[{"name": "Test Item", "category": "test"}]\n```')],
        };

        const result = service.extractStructuredData(markdownResponse);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Test Item');
      });

      it('should handle response with surrounding text', () => {
        const textAroundJsonResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [
            createTextBlock(
              'Here are the items I found:\n[{"name": "Found Item", "category": "misc"}]\nLet me know if you need more details.'
            ),
          ],
        };

        const result = service.extractStructuredData(textAroundJsonResponse);

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Found Item');
      });

      it('should normalize sub_category to subCategory', () => {
        const snakeCaseResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [
            createTextBlock(
              '[{"name": "Item", "category": "test", "sub_category": "subcategory_value"}]'
            ),
          ],
        };

        const result = service.extractStructuredData(snakeCaseResponse);

        expect(result[0].subCategory).toBe('subcategory_value');
      });

      it('should normalize estimated_value to estimatedValue', () => {
        const snakeCaseResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item", "estimated_value": 100}]')],
        };

        const result = service.extractStructuredData(snakeCaseResponse);

        expect(result[0].estimatedValue).toBe(100);
      });

      it('should normalize value to estimatedValue', () => {
        const valueResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item", "value": 200}]')],
        };

        const result = service.extractStructuredData(valueResponse);

        expect(result[0].estimatedValue).toBe(200);
      });

      it('should default quantity to 1', () => {
        const noQuantityResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item"}]')],
        };

        const result = service.extractStructuredData(noQuantityResponse);

        expect(result[0].quantity).toBe(1);
      });

      it('should default confidence to 0.7', () => {
        const noConfidenceResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item"}]')],
        };

        const result = service.extractStructuredData(noConfidenceResponse);

        expect(result[0].confidence).toBe(0.7);
      });

      it('should default name to Unknown Item', () => {
        const noNameResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"category": "misc"}]')],
        };

        const result = service.extractStructuredData(noNameResponse);

        expect(result[0].name).toBe('Unknown Item');
      });

      it('should handle empty features array', () => {
        const emptyFeaturesResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item", "features": []}]')],
        };

        const result = service.extractStructuredData(emptyFeaturesResponse);

        expect(result[0].features).toEqual([]);
      });

      it('should convert non-array features to empty array', () => {
        const stringFeaturesResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{"name": "Item", "features": "blue"}]')],
        };

        const result = service.extractStructuredData(stringFeaturesResponse);

        expect(result[0].features).toEqual([]);
      });
    });

    describe('graceful degradation', () => {
      it('should return empty array for non-text content', () => {
        const nonTextResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [
            {
              type: 'tool_use',
              id: 'tool_1',
              name: 'some_tool',
              input: {},
            } as Anthropic.ToolUseBlock,
          ],
        };

        const result = service.extractStructuredData(nonTextResponse);

        expect(result).toEqual([]);
        expect(logWarning).toHaveBeenCalledWith(
          'First content block is not text',
          expect.objectContaining({
            componentName: 'VisionService',
          })
        );
      });

      it('should return empty array when no JSON found', () => {
        const noJsonResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock("I couldn't identify any items in this image.")],
        };

        const result = service.extractStructuredData(noJsonResponse);

        expect(result).toEqual([]);
        expect(logWarning).toHaveBeenCalledWith(
          'No JSON found in vision response',
          expect.objectContaining({
            componentName: 'VisionService',
          })
        );
      });

      it('should return empty array for invalid JSON', () => {
        const invalidJsonResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[invalid json content that cannot be parsed]')],
        };

        const result = service.extractStructuredData(invalidJsonResponse);

        expect(result).toEqual([]);
        expect(logError).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({
            componentName: 'VisionService',
            userAction: 'extractStructuredData',
          })
        );
      });

      it('should throw when content array is empty (uncaught edge case)', () => {
        const emptyContentResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [],
        };

        // Note: This is an edge case where the catch block also throws because
        // it tries to access firstBlock.type when firstBlock is undefined.
        // The service should ideally handle this, but currently it throws.
        expect(() => service.extractStructuredData(emptyContentResponse)).toThrow(TypeError);
      });

      it('should log error with truncated response content', () => {
        // Create a response with valid array pattern but invalid JSON inside
        const longInvalidJsonResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[{invalid: ' + 'x'.repeat(1000) + '}]')],
        };

        service.extractStructuredData(longInvalidJsonResponse);

        expect(logError).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({
            metadata: expect.objectContaining({
              responseContent: expect.any(String),
            }),
          })
        );
        const logCall = (logError as jest.Mock).mock.calls[0];
        expect(logCall[1].metadata.responseContent.length).toBeLessThanOrEqual(500);
      });
    });
  });

  describe('quickItemCapture', () => {
    describe('happy path', () => {
      it('should extract single item from quick capture', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        const result = await service.quickItemCapture(validBase64Image);

        expect(result).not.toBeNull();
        expect(result?.name).toBe('Blue Coffee Mug');
      });

      it('should return first item when multiple detected', async () => {
        mockCreate.mockResolvedValueOnce(mockMultiItemResponse);

        const result = await service.quickItemCapture(validBase64Image);

        expect(result?.name).toBe('MacBook Pro');
      });

      it('should use lower max_tokens for quick capture', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.quickItemCapture(validBase64Image);

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            max_tokens: 512,
          })
        );
      });

      it('should handle different media types', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.quickItemCapture(validBase64Image, 'image/png');

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    source: expect.objectContaining({
                      media_type: 'image/png',
                    }),
                  }),
                ]),
              },
            ],
          })
        );
      });
    });

    describe('graceful degradation', () => {
      it('should return null when no items detected', async () => {
        const emptyResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('[]')],
        };
        mockCreate.mockResolvedValueOnce(emptyResponse);

        const result = await service.quickItemCapture(validBase64Image);

        expect(result).toBeNull();
      });

      it('should return null when extraction fails', async () => {
        const invalidResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [createTextBlock('No items found in this image')],
        };
        mockCreate.mockResolvedValueOnce(invalidResponse);

        const result = await service.quickItemCapture(validBase64Image);

        expect(result).toBeNull();
      });

      it('should propagate API errors', async () => {
        mockCreate.mockRejectedValueOnce(new Error('API Error'));

        await expect(service.quickItemCapture(validBase64Image)).rejects.toThrow('API Error');
      });
    });

    describe('single object response handling', () => {
      it('should parse single object JSON response from quickItemCapture', async () => {
        const singleObjectResponse: Anthropic.Message = {
          ...mockSuccessResponse,
          content: [
            createTextBlock(
              '{"name": "Single Item", "category": "misc", "estimatedValue": 50, "confidence": 0.9}'
            ),
          ],
        };
        mockCreate.mockResolvedValueOnce(singleObjectResponse);

        const result = await service.quickItemCapture(validBase64Image);

        expect(result).not.toBeNull();
        expect(result!.name).toBe('Single Item');
        expect(result!.category).toBe('misc');
        expect(result!.estimatedValue).toBe(50);
        expect(result!.confidence).toBe(0.9);
      });
    });
  });

});
