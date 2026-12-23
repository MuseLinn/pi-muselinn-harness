// ============================================================
// Lightweight harness i18n (pure).
//
// Locale resolution order:
//   1. explicit override (`en` | `zh-CN`)
//   2. PI_MUSELINN_LOCALE
//   3. LANG / LC_ALL / LC_MESSAGES when they start with zh
//   4. default `en`
//
// `auto` follows 2–4. Tool schemas and programmatic APIs stay English.
// ============================================================

import { en, type MessageKey } from "./en.ts";
import { zhCN } from "./zh-CN.ts";

export type LocaleId = "en" | "zh-CN";
export type LocaleSetting = LocaleId | "auto";

export const LOCALES: readonly LocaleId[] = ["en", "zh-CN"];
export const LOCALE_SETTINGS: readonly LocaleSetting[] = ["en", "zh-CN", "auto"];

const CATALOGS: Record<LocaleId, Record<MessageKey, string>> = {
  en,
  "zh-CN": zhCN,
};

let currentSetting: LocaleSetting = "auto";
let currentLocale: LocaleId = "en";

export function isLocaleSetting(value: unknown): value is LocaleSetting {
  return value === "en" || value === "zh-CN" || value === "auto";
}

export function detectLocaleFromEnv(env: NodeJS.ProcessEnv = process.env): LocaleId {
  const explicit = (env.PI_MUSELINN_LOCALE || "").trim();
  if (explicit === "zh-CN" || explicit.toLowerCase() === "zh" || explicit.toLowerCase() === "zh_cn") {
    return "zh-CN";
  }
  if (explicit === "en" || explicit.toLowerCase() === "en_us" || explicit.toLowerCase() === "en-us") {
    return "en";
  }
  const raw = `${env.LC_ALL || ""} ${env.LC_MESSAGES || ""} ${env.LANG || ""}`.toLowerCase();
  if (/(^|[\s.])zh([_-]|$)/.test(raw) || raw.includes("zh_cn") || raw.includes("zh-cn") || raw.includes("zh_hans")) {
    return "zh-CN";
  }
  return "en";
}

export function resolveLocale(setting: LocaleSetting | undefined, env: NodeJS.ProcessEnv = process.env): LocaleId {
  if (setting === "en" || setting === "zh-CN") return setting;
  return detectLocaleFromEnv(env);
}

export function setLocaleSetting(setting: LocaleSetting, env: NodeJS.ProcessEnv = process.env): LocaleId {
  currentSetting = setting;
  currentLocale = resolveLocale(setting, env);
  return currentLocale;
}

export function getLocaleSetting(): LocaleSetting {
  return currentSetting;
}

export function getLocale(): LocaleId {
  return currentLocale;
}

export function catalogKeys(locale: LocaleId = "en"): MessageKey[] {
  return Object.keys(CATALOGS[locale]) as MessageKey[];
}

export function catalogsHaveParity(): { ok: boolean; missing: string[] } {
  const enKeys = new Set(Object.keys(en));
  const zhKeys = new Set(Object.keys(zhCN));
  const missing: string[] = [];
  for (const key of enKeys) if (!zhKeys.has(key)) missing.push(`zh-CN missing ${key}`);
  for (const key of zhKeys) if (!enKeys.has(key)) missing.push(`en missing ${key}`);
  return { ok: missing.length === 0, missing };
}

/** True when `choice` is the English catalog value or the active-locale value. */
export function matchesLabel(choice: string | undefined, key: MessageKey): boolean {
  if (!choice) return false;
  return choice === en[key] || choice === t(key);
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const table = CATALOGS[currentLocale] ?? en;
  let text = table[key] ?? en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

// Default to env detection at module load so command registration sees a locale.
setLocaleSetting("auto");
