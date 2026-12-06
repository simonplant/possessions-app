import { oauthJson, preflight } from '@/services/oauth/errors';
import { authorizationServerMetadata } from '@/services/oauth/metadata';

export const dynamic = 'force-dynamic';

export const GET = () => oauthJson(authorizationServerMetadata());
export const OPTIONS = preflight;
