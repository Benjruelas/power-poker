/**
 * Bearer auth for `/api/agent/*`. Cookie sessions are not accepted —
 * agents must send `Authorization: Bearer ${AGENT_API_TOKEN}`.
 */

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getAgentApiToken(): string {
  return process.env.AGENT_API_TOKEN?.trim() ?? "";
}

export function extractBearerToken(
  authorizationHeader: string | null
): string {
  if (!authorizationHeader) return "";
  const m = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  return m?.[1]?.trim() ?? "";
}

export function verifyAgentBearer(
  authorizationHeader: string | null
): boolean {
  const expected = getAgentApiToken();
  if (!expected) return false;
  const token = extractBearerToken(authorizationHeader);
  if (!token) return false;
  return timingSafeEqual(token, expected);
}
