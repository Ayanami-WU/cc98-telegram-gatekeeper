import type { GroupConfig } from "../types";

interface RawGroupConfig {
  key?: unknown;
  chatId?: unknown;
  name?: unknown;
  description?: unknown;
  verificationTtlMinutes?: unknown;
}

export function parseGroupsConfig(raw: string): GroupConfig[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("GROUPS_CONFIG_JSON must be a JSON array");
  }

  return parsed.map((value, index) => normalizeGroupConfig(value, `groups[${index}]`));
}

export function getGroupConfigByChatId(groups: GroupConfig[], chatId: number): GroupConfig | null {
  return groups.find((group) => group.chatId === chatId) ?? null;
}

export function getGroupConfigByKey(groups: GroupConfig[], key: string | null): GroupConfig | null {
  if (!key) {
    return null;
  }

  return groups.find((group) => group.key === key) ?? null;
}

function normalizeGroupConfig(value: unknown, label: string): GroupConfig {
  if (!value || typeof value !== "object") {
    throw new Error(`${label} must be an object`);
  }

  const raw = value as RawGroupConfig;
  return {
    key: asNonEmptyString(raw.key, `${label}.key`),
    chatId: asSafeInteger(raw.chatId, `${label}.chatId`),
    name: asNonEmptyString(raw.name, `${label}.name`),
    description: asNullableString(raw.description, `${label}.description`),
    verificationTtlMinutes: asPositiveInteger(
      raw.verificationTtlMinutes ?? 30,
      `${label}.verificationTtlMinutes`,
    ),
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

function asSafeInteger(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value === 0) {
    throw new Error(`${label} must be a non-zero safe integer`);
  }

  return value;
}
