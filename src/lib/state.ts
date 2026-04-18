const encoder = new TextEncoder();

export function generateState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return toBase64Url(bytes);
}

export async function signState(state: string, secret: string): Promise<string> {
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(state));
  return toBase64Url(new Uint8Array(signature));
}

export async function verifyState(
  state: string,
  signature: string,
  secret: string,
): Promise<boolean> {
  const expected = await signState(state, secret);
  return timingSafeEqual(expected, signature);
}

export async function createSignedStateToken(value: string, secret: string): Promise<string> {
  const signature = await signState(value, secret);
  return `${value}.${signature}`;
}

export async function readSignedStateToken(
  token: string,
  secret: string,
): Promise<string | null> {
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === token.length - 1) {
    return null;
  }

  const value = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  if (!(await verifyState(value, signature, secret))) {
    return null;
  }

  return value;
}

async function importKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function toBase64Url(bytes: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...bytes));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let result = 0;
  for (let index = 0; index < left.length; index += 1) {
    result |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return result === 0;
}
