import { NextResponse } from 'next/server';
import { ServiceFactory } from '@/lib/service-factory';
import { withAuth, parseJsonBody, ApiError } from '@/lib/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// POST /api/chat - Natural language queries about inventory using Claude
export const POST = withAuth(async (request, { userId }) => {
  const parsed = await parseJsonBody<{ message?: string; conversationHistory?: ChatMessage[] }>(
    request
  );
  if (!parsed.success) return parsed.response;

  const { message, conversationHistory } = parsed.data;

  if (!message) {
    return ApiError.badRequest('Message is required');
  }

  const chatService = ServiceFactory.getInstance().getChatService();
  const result = await chatService.query(userId, message, conversationHistory);

  return NextResponse.json({
    data: {
      message: result.response,
      toolsUsed: result.toolsUsed,
      itemLinks: result.itemLinks,
      tokenUsage: result.tokenUsage,
    },
  });
});
