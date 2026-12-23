// ============================================================
// Task Browser host layout (pure).
//
// pi 1.0+ defaults to fullscreen; overlayOptions (width / maxHeight /
// margin) have been on ctx.ui.custom since the 1.4 line. Older hosts
// that ignore unknown option fields still get a usable overlay.
// ============================================================

export interface TaskBrowserHostCaps {
  /** Host accepted overlayOptions on ctx.ui.custom. */
  overlayOptions: boolean;
  /** Host TUI is in fullscreen / alternate-screen mode. */
  fullscreen: boolean;
  rows?: number;
  columns?: number;
}

export interface TaskBrowserCustomOptions {
  overlay: true;
  overlayOptions?: {
    width: "100%";
    maxHeight: "100%";
    anchor: "top-left";
    margin: 0;
  };
  blocked: { kind: "question"; message: string };
}

const FALLBACK_ROWS = 24;
const MIN_ROWS = 10;

export function detectTaskBrowserHost(input: {
  tui?: { mode?: string; terminal?: { rows?: number; columns?: number } } | null;
  customArityOrOptions?: boolean;
}): TaskBrowserHostCaps {
  const rows = input.tui?.terminal?.rows;
  const columns = input.tui?.terminal?.columns;
  return {
    overlayOptions: input.customArityOrOptions !== false,
    fullscreen: input.tui?.mode === "fullscreen",
    rows: typeof rows === "number" && rows > 0 ? rows : undefined,
    columns: typeof columns === "number" && columns > 0 ? columns : undefined,
  };
}

export function resolveBrowserRows(caps: TaskBrowserHostCaps, fallback = FALLBACK_ROWS): number {
  const rows = caps.rows && caps.rows > 0 ? caps.rows : fallback;
  return Math.max(MIN_ROWS, rows);
}

export function taskBrowserCustomOptions(
  caps: TaskBrowserHostCaps,
  blockedMessage: string,
): TaskBrowserCustomOptions {
  const options: TaskBrowserCustomOptions = {
    overlay: true,
    blocked: { kind: "question", message: blockedMessage },
  };
  if (caps.overlayOptions) {
    options.overlayOptions = {
      width: "100%",
      maxHeight: "100%",
      anchor: "top-left",
      margin: 0,
    };
  }
  return options;
}
