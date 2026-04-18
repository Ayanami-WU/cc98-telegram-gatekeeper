import { timingSafeEqual } from "./state";

export function isValidOpsToken(expected: string, actual: string | null): boolean {
  if (!actual) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}

export function readBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }

  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function trimOrNull(value: string | null | undefined, maxLength = 128): string | null {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  return trimmed.slice(0, maxLength);
}
