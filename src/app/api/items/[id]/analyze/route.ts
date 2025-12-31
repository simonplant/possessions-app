import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { db } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { visionQueue } from '@/lib/queue/queues';
import { readFile } from 'fs/promises';
import { join } from 'path';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;
    const itemId = params.id;

    // Get the item
    const item = await db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.userId, userId)),
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    // Check if item has images
    const imageUrls = (item.images as string[]) || [];
    if (imageUrls.length === 0) {
      return NextResponse.json(
        { error: 'Item has no images to analyze' },
        { status: 400 }
      );
    }

    // Queue vision analysis jobs for each image
    const jobPromises = imageUrls.map(async (imageUrl, index) => {
      // Read the image file and convert to base64
      const imagePath = join(process.cwd(), 'public', imageUrl);
      const imageBuffer = await readFile(imagePath);
      const imageData = imageBuffer.toString('base64');

      // Determine media type from extension
      const ext = imageUrl.split('.').pop()?.toLowerCase();
      const mediaTypeMap: Record<string, 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'> = {
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        webp: 'image/webp',
      };
      const mediaType = mediaTypeMap[ext || ''] || 'image/jpeg';

      // Add job to vision queue
      const job = await visionQueue.add(
        'analyze-item-image',
        {
          imageUrl,
          imageData: `${imageData}`,
          userId,
          itemId,
          mediaType,
          prompt: `Analyze this image of "${item.name}" and extract detailed information about the item(s) visible.

For each item, provide:
- name (if different or more specific than "${item.name}")
- category and subcategory
- estimated value or value range
- condition (new, good, fair, poor)
- notable features, brand, model, or distinguishing characteristics
- dimensions or size if visible
- quantity if multiple items

Return the data as structured JSON.`,
        },
        {
          priority: index === 0 ? 1 : 5, // Higher priority for first image
        }
      );

      return job.id;
    });

    const jobIds = await Promise.all(jobPromises);

    return NextResponse.json({
      message: `Queued ${jobIds.length} image(s) for AI analysis`,
      jobIds,
    });
  } catch (error) {
    console.error('Vision analysis error:', error);
    return NextResponse.json(
      { error: 'Failed to queue vision analysis' },
      { status: 500 }
    );
  }
}
