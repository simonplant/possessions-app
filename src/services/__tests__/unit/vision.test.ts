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

  describe('analyzeImage', () => {
    describe('happy path', () => {
      it('should analyze an image with default prompt', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        const result = await service.analyzeImage(validBase64Image);

        expect(mockCreate).toHaveBeenCalledWith({
          model: 'claude-sonnet-5-5',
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
                    media_type: 'image/jpeg',
                    data: validBase64Image,
                  },
                },
                {
                  type: 'text',
                  text: expect.stringContaining('Analyze this image'),
                },
              ],
            },
          ],
        });
        expect(result).toEqual(mockSuccessResponse);
      });

      it('should analyze an image with custom prompt', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);
        const customPrompt = 'Count the items in this photo';

        const result = await service.analyzeImage(validBase64Image, customPrompt);

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    type: 'text',
                    text: customPrompt,
                  }),
                ]),
              },
            ],
          })
        );
        expect(result).toEqual(mockSuccessResponse);
      });

      it('should handle different media types', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeImage(validBase64Image, undefined, 'image/png');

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

      it('should support webp format', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeImage(validBase64Image, undefined, 'image/webp');

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    source: expect.objectContaining({
                      media_type: 'image/webp',
                    }),
                  }),
                ]),
              },
            ],
          })
        );
      });

      it('should support gif format', async () => {
        mockCreate.mockResolvedValueOnce(mockSuccessResponse);

        await service.analyzeImage(validBase64Image, undefined, 'image/gif');

        expect(mockCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            messages: [
              {
                role: 'user',
                content: expect.arrayContaining([
                  expect.objectContaining({
                    source: expect.objectContaining({
                      media_type: 'image/gif',
                    }),
                  }),
                ]),
              },
            ],
          })
        );
      });
    });

    describe('rate limiting', () => {
      it('should propagate rate limit errors', async () => {
        const rateLimitError = new Error('Rate limit exceeded');
        (rateLimitError as unknown as { status: number }).status = 429;
        mockCreate.mockRejectedValueOnce(rateLimitError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Rate limit exceeded');
      });

      it('should propagate rate limit error with retry-after header info', async () => {
        const rateLimitError = Object.assign(new Error('rate_limit_error'), {
          status: 429,
          headers: { 'retry-after': '60' },
        });
        mockCreate.mockRejectedValueOnce(rateLimitError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('rate_limit_error');
      });
    });

    describe('timeout handling', () => {
      it('should propagate timeout errors', async () => {
        const timeoutError = new Error('Request timeout');
        timeoutError.name = 'TimeoutError';
        mockCreate.mockRejectedValueOnce(timeoutError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Request timeout');
      });

      it('should propagate connection timeout errors', async () => {
        const connectionError = new Error('ETIMEDOUT');
        (connectionError as NodeJS.ErrnoException).code = 'ETIMEDOUT';
        mockCreate.mockRejectedValueOnce(connectionError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('ETIMEDOUT');
      });
    });

    describe('API key failures', () => {
      it('should propagate authentication errors', async () => {
        const authError = Object.assign(new Error('Invalid API key'), {
          status: 401,
          type: 'authentication_error',
        });
        mockCreate.mockRejectedValueOnce(authError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Invalid API key');
      });

      it('should propagate permission errors', async () => {
        const permissionError = Object.assign(new Error('Permission denied'), {
          status: 403,
          type: 'permission_error',
        });
        mockCreate.mockRejectedValueOnce(permissionError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Permission denied');
      });
    });

    describe('invalid image handling', () => {
      it('should propagate invalid image errors from API', async () => {
        const invalidImageError = Object.assign(new Error('Invalid base64 data'), {
          status: 400,
          type: 'invalid_request_error',
        });
        mockCreate.mockRejectedValueOnce(invalidImageError);

        await expect(service.analyzeImage('not-valid-base64')).rejects.toThrow(
          'Invalid base64 data'
        );
      });

      it('should propagate unsupported media type errors', async () => {
        const mediaTypeError = Object.assign(new Error('Unsupported media type'), {
          status: 400,
          type: 'invalid_request_error',
        });
        mockCreate.mockRejectedValueOnce(mediaTypeError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow(
          'Unsupported media type'
        );
      });
    });

    describe('large image handling', () => {
      it('should propagate payload too large errors', async () => {
        const payloadError = Object.assign(new Error('Request payload too large'), {
          status: 413,
          type: 'request_too_large',
        });
        mockCreate.mockRejectedValueOnce(payloadError);

        const largeImage = 'x'.repeat(1000000); // 1MB of data
        await expect(service.analyzeImage(largeImage)).rejects.toThrow('Request payload too large');
      });
    });

    describe('network errors', () => {
      it('should propagate network errors', async () => {
        const networkError = new Error('Network error');
        (networkError as NodeJS.ErrnoException).code = 'ENOTFOUND';
        mockCreate.mockRejectedValueOnce(networkError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Network error');
      });

      it('should propagate connection refused errors', async () => {
        const connectionError = new Error('Connection refused');
        (connectionError as NodeJS.ErrnoException).code = 'ECONNREFUSED';
        mockCreate.mockRejectedValueOnce(connectionError);

        await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Connection refused');
      });
    });
  });

  describe('bulkAnalyzeImages', () => {
    it('should analyze multiple images in parallel', async () => {
      mockCreate.mockResolvedValue(mockSuccessResponse);

      const images = [validBase64Image, validBase64Image, validBase64Image];
      const results = await service.bulkAnalyzeImages(images);

      expect(mockCreate).toHaveBeenCalledTimes(3);
      expect(results).toHaveLength(3);
      results.forEach((result) => {
        expect(result).toEqual(mockSuccessResponse);
      });
    });

    it('should handle empty array', async () => {
      const results = await service.bulkAnalyzeImages([]);

      expect(mockCreate).not.toHaveBeenCalled();
      expect(results).toEqual([]);
    });

    it('should propagate errors for any failed image', async () => {
      mockCreate
        .mockResolvedValueOnce(mockSuccessResponse)
        .mockRejectedValueOnce(new Error('API Error'))
        .mockResolvedValueOnce(mockSuccessResponse);

      const images = [validBase64Image, validBase64Image, validBase64Image];

      await expect(service.bulkAnalyzeImages(images)).rejects.toThrow('API Error');
    });

    it('should handle single image in array', async () => {
      mockCreate.mockResolvedValueOnce(mockSuccessResponse);

      const results = await service.bulkAnalyzeImages([validBase64Image]);

      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(results).toHaveLength(1);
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

  describe('service graceful degradation', () => {
    it('should handle API returning 500 errors', async () => {
      const serverError = Object.assign(new Error('Internal server error'), {
        status: 500,
        type: 'api_error',
      });
      mockCreate.mockRejectedValueOnce(serverError);

      await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Internal server error');
    });

    it('should handle API returning 502 errors', async () => {
      const gatewayError = Object.assign(new Error('Bad gateway'), {
        status: 502,
        type: 'api_error',
      });
      mockCreate.mockRejectedValueOnce(gatewayError);

      await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Bad gateway');
    });

    it('should handle API returning 503 errors', async () => {
      const unavailableError = Object.assign(new Error('Service unavailable'), {
        status: 503,
        type: 'api_error',
      });
      mockCreate.mockRejectedValueOnce(unavailableError);

      await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('Service unavailable');
    });

    it('should handle overloaded API', async () => {
      const overloadedError = Object.assign(new Error('API is overloaded'), {
        status: 529,
        type: 'overloaded_error',
      });
      mockCreate.mockRejectedValueOnce(overloadedError);

      await expect(service.analyzeImage(validBase64Image)).rejects.toThrow('API is overloaded');
    });
  });
});
