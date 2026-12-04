/**
 * Test Mocks
 *
 * Mock implementations for external dependencies
 */

import type Anthropic from '@anthropic-ai/sdk';

/**
 * Mock Claude Vision API response
 */
export function mockClaudeVisionResponse(
  items: Array<{ name: string; category?: string; description?: string }>
): Anthropic.Messages.Message {
  const itemsJson = JSON.stringify({ items });

  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [
      {
        type: 'text',
        text: itemsJson,
      },
    ],
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: {
      input_tokens: 100,
      output_tokens: 50,
    },
  } as Anthropic.Messages.Message;
}

/**
 * Mock Claude Chat API response
 */
export function mockClaudeChatResponse(text: string): Anthropic.Messages.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [
      {
        type: 'text',
        text,
      },
    ],
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    container: null,
    diagnostics: null,
    usage: {
      input_tokens: 100,
      output_tokens: 50,
    },
  } as Anthropic.Messages.Message;
}

/**
 * Mock Anthropic SDK
 */
export function mockAnthropicSdk() {
  return {
    messages: {
      create: jest.fn(),
    },
  };
}

/**
 * Mock NextAuth session
 */
export function mockSession(userId: string = 'test-user-123') {
  return {
    user: {
      id: userId,
      email: 'test@example.com',
      name: 'Test User',
    },
    expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };
}
