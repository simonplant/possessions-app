import { createHash } from 'node:crypto';

/** RFC 7636 S256: a challenge is BASE64URL(SHA256(verifier)), 43 characters. */
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const VERIFIER = /^[A-Za-z0-9._~-]{43,128}$/;

export const isChallenge = (value: string) => CHALLENGE.test(value);

export function verifierMatches(verifier: string, challenge: string): boolean {
  return (
    VERIFIER.test(verifier) &&
    createHash('sha256').update(verifier).digest('base64url') === challenge
  );
}
