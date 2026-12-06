import { z } from 'zod';
import { captureBytes } from '@/domain';
import { ServiceFactory } from '@/lib/service-factory';
import { UnsupportedImageError, visionMediaType } from '@/services/vision';
import { NAME_MAX, TEXT_MAX, cleanText } from '../present';
import { ToolError } from '../result';
import { FETCHES, defineTool } from '../tool';
import { inputBytes } from './write';

const Candidate = z.object({
  name: z.string(),
  category: z.string(),
  description: z.string(),
  estimatedValue: z.number(),
  confidence: z.number(),
});

export const analyzePhotoTool = defineTool({
  name: 'analyze_photo',
  title: 'Analyze photo',
  description:
    'Identify the items in a photo (an https url, base64 bytes, or a captureId from list_captures) and return candidates with name, category, description, estimated value (USD) and confidence. Writes nothing; pass candidates to add_items to record them.',
  annotations: FETCHES,
  write: false,
  input: z.strictObject({
    url: z.string().optional().describe('https URL of the photo'),
    base64: z.string().optional().describe('The photo bytes, base64'),
    captureId: z.string().optional().describe('ID of an uploaded capture'),
  }),
  output: z.object({ candidates: z.array(Candidate) }),
  run: async ({ url, base64, captureId }, { principal, progress }) => {
    if (captureId !== undefined && (url !== undefined || base64 !== undefined)) {
      throw new ToolError('INVALID_INPUT', 'give exactly one of url, base64 or captureId', 'url');
    }
    const { bytes } =
      captureId !== undefined
        ? await captureBytes(principal.userId, captureId)
        : await inputBytes({ url, base64 });
    await progress(1, 3, 'photo received');
    const data = Buffer.from(bytes).toString('base64');
    let mediaType;
    try {
      mediaType = visionMediaType(data);
    } catch (e) {
      if (e instanceof UnsupportedImageError) {
        const field = captureId !== undefined ? 'captureId' : url ? 'url' : 'base64';
        throw new ToolError('INVALID_INPUT', 'the photo must be JPEG, PNG, WebP or GIF', field);
      }
      throw e;
    }
    await progress(2, 3, 'sent to vision');
    let detected;
    try {
      detected = await ServiceFactory.getInstance()
        .getVisionService()
        .analyzeContainerContents(data, mediaType);
    } catch {
      throw new ToolError('UPSTREAM_ERROR', 'the vision service failed; try again later');
    }
    const candidates = detected.map((d) => ({
      name: cleanText(d.name, NAME_MAX),
      category: cleanText(d.category ?? '', TEXT_MAX),
      description: cleanText(d.description ?? (d.features ?? []).join(', '), TEXT_MAX),
      estimatedValue: typeof d.estimatedValue === 'number' ? d.estimatedValue : 0,
      confidence: typeof d.confidence === 'number' ? d.confidence : 0,
    }));
    await progress(3, 3, 'parsed');
    return {
      data: { candidates },
      text: [
        `${candidates.length} candidates; nothing was saved`,
        ...candidates.map(
          (c) => `${c.name} (${c.category}) ~$${c.estimatedValue}, confidence ${c.confidence}`
        ),
      ].join('\n'),
    };
  },
});

export const ASSIST_TOOLS = [analyzePhotoTool];
