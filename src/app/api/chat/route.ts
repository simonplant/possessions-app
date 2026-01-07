import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq } from 'drizzle-orm';
import Anthropic from '@anthropic-ai/sdk';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const { message, conversationHistory } = await request.json();

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    // Fetch user's inventory with location information
    const userItems = await db.query.items.findMany({
      where: eq(items.userId, userId),
      with: {
        currentProperty: true,
        currentLocation: {
          with: { property: true },
        },
        currentContainer: {
          with: { currentProperty: true },
        },
      },
    });

    // Build context about the user's inventory
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const inventoryContext = userItems.map((item: any) => {
      let location = 'No specific location';
      if (item.currentLocation) {
        location = `${item.currentLocation.property?.name ?? item.currentProperty?.name ?? 'Unknown'} - ${item.currentLocation.name}`;
      } else if (item.currentContainer) {
        location = item.currentContainer.currentProperty
          ? `${item.currentContainer.currentProperty.name} - ${item.currentContainer.name}`
          : item.currentContainer.name;
      }

      return {
        name: item.name,
        description: item.description,
        category: item.category,
        quantity: item.quantity,
        value: item.value,
        state: item.state,
        location,
      };
    });

    // Create Claude client
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'AI service not configured' }, { status: 500 });
    }

    const client = new Anthropic({ apiKey });

    // Build the system prompt with inventory context
    const systemPrompt = `You are a helpful assistant that helps users find and understand information about their personal possessions inventory.

The user has ${userItems.length} items in their inventory. Here's their complete inventory:

${JSON.stringify(inventoryContext, null, 2)}

When answering questions:
- Be conversational and helpful
- Provide specific details from the inventory
- If asked about locations, include the full location path
- If asked to count or summarize, be accurate
- If the user asks about items they don't have, politely let them know
- Suggest related items or information that might be helpful
- Keep responses concise but informative`;

    // Call Claude API
    const response = await client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        ...(conversationHistory || []),
        {
          role: 'user',
          content: message,
        },
      ],
    });

    // Extract the text response
    const assistantMessage =
      response.content[0].type === 'text'
        ? response.content[0].text
        : 'Sorry, I could not process that request.';

    return NextResponse.json({
      message: assistantMessage,
      conversationId: response.id,
    });
  } catch (error) {
    console.error('Chat error:', error);
    return NextResponse.json({ error: 'Failed to process chat message' }, { status: 500 });
  }
}
