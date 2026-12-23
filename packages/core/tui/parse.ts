// ============================================================
// TUI — /tui argument parsing (pure, no pi imports).
//
//   /tui                            → status
//   /tui style <plain|boxed|compact>  → editor chrome
//   /tui shimmer <classic|kitt|disabled> → working-message sweep
//   /tui timing                     → render timing stats (env-gated)
// ============================================================

import { EDITOR_STYLES, type EditorStyle } from "./box.ts";
import { LOCALE_SETTINGS, type LocaleSetting } from "../i18n/index.ts";

export const SHIMMER_MODES = ["classic", "kitt", "disabled"] as const;
export type ShimmerMode = (typeof SHIMMER_MODES)[number];

export type TuiCommand =
  | { kind: "status" }
  | { kind: "style"; style: EditorStyle }
  | { kind: "shimmer"; shimmer: ShimmerMode }
  | { kind: "locale"; locale: LocaleSetting }
  | { kind: "timing" }
  | { kind: "error"; message: string };

export function parseTuiArgs(args: string): TuiCommand {
  const tokens = (args || "").trim().split(/\s+/).filter((t) => t.length > 0);
  if (tokens.length === 0) return { kind: "status" };

  const sub = tokens[0].toLowerCase();
  if (sub === "style") {
    const style = (tokens[1] || "").toLowerCase();
    if ((EDITOR_STYLES as readonly string[]).includes(style)) {
      return { kind: "style", style: style as EditorStyle };
    }
    return { kind: "error", message: `Usage: /tui style <${EDITOR_STYLES.join("|")}>` };
  }
  if (sub === "shimmer") {
    const mode = (tokens[1] || "").toLowerCase();
    if ((SHIMMER_MODES as readonly string[]).includes(mode)) {
      return { kind: "shimmer", shimmer: mode as ShimmerMode };
    }
    return { kind: "error", message: `Usage: /tui shimmer <${SHIMMER_MODES.join("|")}>` };
  }
  if (sub === "locale") {
    const locale = (tokens[1] || "").trim();
    const normalized = locale.toLowerCase() === "zh-cn" || locale.toLowerCase() === "zh" ? "zh-CN" : locale.toLowerCase();
    if ((LOCALE_SETTINGS as readonly string[]).includes(normalized) || normalized === "zh-CN") {
      return { kind: "locale", locale: (normalized === "zh-CN" ? "zh-CN" : normalized) as LocaleSetting };
    }
    return { kind: "error", message: "Usage: /tui locale <en|zh-CN|auto>" };
  }
  if (sub === "timing") {
    return { kind: "timing" };
  }
  if (sub === "status") {
    return { kind: "status" };
  }
  return {
    kind: "error",
    message: "Usage: /tui style <plain|boxed|compact> | /tui shimmer <classic|kitt|disabled> | /tui locale <en|zh-CN|auto> | /tui timing",
  };
}
