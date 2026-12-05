import { oauthJson, preflight } from '@/services/oauth/errors';
import { protectedResourceMetadata } from '@/services/oauth/metadata';

export const dynamic = 'force-dynamic';

export const GET = () => oauthJson(protectedResourceMetadata());
export const OPTIONS = preflight;
