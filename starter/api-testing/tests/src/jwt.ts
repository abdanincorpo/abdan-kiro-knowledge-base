/**
 * JWT helpers for the authorization scenarios and the token preflight.
 * Only the payload is decoded (no signature verification) — enough to read the
 * exp claim and explain why a token was rejected.
 */

export function stripBearer(token: string): string {
  return token.replace(/^Bearer\s+/i, "").trim();
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = stripBearer(token).split(".");
  if (parts.length !== 3) return null;
  try {
    const json = Buffer.from(parts[1] ?? "", "base64url").toString("utf8");
    const payload: unknown = JSON.parse(json);
    return payload !== null && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Expiry of a JWT as a Date, or null if the token has no readable exp claim. */
export function jwtExpiry(token: string): Date | null {
  const exp = decodeJwtPayload(token)?.exp;
  return typeof exp === "number" ? new Date(exp * 1000) : null;
}

/**
 * Return the token with one signature character changed.
 *
 * A MIDDLE character is changed on purpose: the last base64url character of a
 * signature can carry unused padding bits, so changing it may decode to the
 * exact same signature bytes and the "tampered" token would still be valid.
 */
export function tamperSignature(token: string): string {
  const parts = stripBearer(token).split(".");
  const signature = parts[2];
  if (parts.length !== 3 || signature === undefined || signature.length < 4) {
    return `${stripBearer(token)}x`;
  }
  const i = Math.floor(signature.length / 2);
  const swapped = signature[i] === "A" ? "B" : "A";
  parts[2] = signature.slice(0, i) + swapped + signature.slice(i + 1);
  return parts.join(".");
}
