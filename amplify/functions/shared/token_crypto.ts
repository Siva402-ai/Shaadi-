import crypto from "node:crypto";

export interface SignedRsvpTokenPayload {
  tokenId: string;
  eventId: string;
  partyId: string;
  expiresAtIso: string;
}

export function createSignedRsvpToken(
  payload: SignedRsvpTokenPayload,
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedRsvpToken(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): { valid: boolean; payload?: SignedRsvpTokenPayload; reason?: string } {
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "Malformed RSVP token" };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: "Invalid RSVP token signature" };
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SignedRsvpTokenPayload;
    if (Date.parse(payload.expiresAtIso) <= nowMs) {
      return { valid: false, reason: "RSVP token has expired" };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "Invalid RSVP token payload" };
  }
}

export function hashTokenId(tokenId: string): string {
  return crypto.createHash("sha256").update(tokenId).digest("hex");
}
