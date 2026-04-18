import type { GroupConfig } from "../types";

interface RawGroupConfig {
  key?: unknown;
  name?: unknown;
  description?: unknown;
  claimTtlMinutes?: unknown;
  opsNotes?: unknown;
}

export function parseGroupsConfig(raw: string): GroupConfig[] {
  const parsed = JSON.parse(raw) as unknown;

  if (Array.isArray(parsed)) {
    return parsed.map((value, index) => normalizeGroupConfig(value, `groups[${index}]`));
  }

  if (parsed && typeof parsed === "object") {
    return Object.entries(parsed as Record<string, unknown>).map(([key, value]) =>
      normalizeGroupConfig(value, `groups.${key}`, key),
    );
  }

  throw new Error("GROUPS_CONFIG_JSON must be a JSON array or object");
}

export function getGroupConfig(groups: GroupConfig[], key: string): GroupConfig | null {
  return groups.find((group) => group.key === key) ?? null;
}

function normalizeGroupConfig(
  value: unknown,
  label: string,
  fallbackKey?: string,
): GroupConfig {
  if (!value || typeof value !== "object") {
    throw new Error(`${label} must be an object`);
  }

  const raw = value as RawGroupConfig;
  const key = asNonEmptyString(raw.key ?? fallbackKey, `${label}.key`);
  const name = asNonEmptyString(raw.name, `${label}.name`);
  const description = asNullableString(raw.description, `${label}.description`);
  const claimTtlMinutes = asPositiveInteger(
    raw.claimTtlMinutes ?? 30,
    `${label}.claimTtlMinutes`,
  );
  const opsNotes = asNullableString(raw.opsNotes, `${label}.opsNotes`);

  return {
    key,
    name,
    description,
    claimTtlMinutes,
    opsNotes,
  };
}

function asNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} must be a non-empty string`);
  }

  return value.trim();
}

function asNullableString(value: unknown, label: string): string | null {
  if (value == null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error(`${label} must be a string when provided`);
  }

  return value.trim() || null;
}

function asPositiveInteger(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }

  return value;
}
