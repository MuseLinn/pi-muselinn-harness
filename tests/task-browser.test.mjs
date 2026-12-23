// Task Explorer layout + render tests.
// Layout helpers are pure. The component render path loads pi-tui through
// the same jiti CJS loader used by the other suites.
import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";

import { jitiUrl } from "./jiti-path.mjs";
const { createJiti } = await import(jitiUrl());
const jiti = createJiti(import.meta.url ?? __filename, { moduleCache: false });
const nativeRequire = createRequire(import.meta.url);
const moduleCache = new Map();

function resolveSpec(spec, parentFile) {
  if (!spec.startsWith(".")) return { native: spec };
  const clean = spec.endsWith(".js") ? spec.slice(0, -3) : spec;
  const base = path.resolve(path.dirname(parentFile), clean);
  for (const c of [base + ".ts", base + ".js", base]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return { file: c };
  }
  throw new Error(`Cannot resolve ${spec} from ${parentFile}`);
}

function loadTs(file) {
  const key = path.resolve(file);
  if (moduleCache.has(key)) return moduleCache.get(key).exports;
  const code = jiti.transform({ source: fs.readFileSync(key, "utf8"), filename: key, ts: true });
  const module = { exports: {} };
  moduleCache.set(key, module);
  const localRequire = (spec) => {
    const r = resolveSpec(spec, key);
    return r.native ? nativeRequire(spec) : loadTs(r.file);
  };
  new Function("exports", "require", "module", "__filename", "__dirname", code)(
    module.exports, localRequire, module, key, path.dirname(key));
  return module.exports;
}

const EXT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const layout = loadTs(`${EXT}/packages/core/swarm/task-browser-layout.ts`);
const i18n = loadTs(`${EXT}/packages/core/i18n/index.ts`);

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}

const modern = layout.detectTaskBrowserHost({
  tui: { mode: "fullscreen", terminal: { rows: 40, columns: 120 } },
});
check("detect: fullscreen host reports mode and size",
  modern.fullscreen === true && modern.rows === 40 && modern.columns === 120 && modern.overlayOptions === true,
  JSON.stringify(modern));

const legacy = layout.detectTaskBrowserHost({ tui: null });
check("detect: missing tui falls back without size",
  legacy.fullscreen === false && legacy.rows === undefined && legacy.overlayOptions === true,
  JSON.stringify(legacy));

const noOverlay = layout.detectTaskBrowserHost({ tui: { terminal: { rows: 24 } }, customArityOrOptions: false });
check("detect: overlayOptions can be disabled for legacy hosts", noOverlay.overlayOptions === false);

check("rows: uses terminal rows when present", layout.resolveBrowserRows(modern) === 40);
check("rows: missing size falls back to 24", layout.resolveBrowserRows(legacy) === 24);
check("rows: never below the 10-row floor", layout.resolveBrowserRows({ overlayOptions: true, fullscreen: false, rows: 4 }) === 10);

const modernOpts = layout.taskBrowserCustomOptions(modern, "Task browser");
check("options: modern host gets full-viewport overlay",
  modernOpts.overlay === true &&
  modernOpts.overlayOptions?.width === "100%" &&
  modernOpts.overlayOptions?.maxHeight === "100%" &&
  modernOpts.overlayOptions?.margin === 0 &&
  modernOpts.blocked.kind === "question",
  JSON.stringify(modernOpts));

const legacyOpts = layout.taskBrowserCustomOptions(noOverlay, "Task browser");
check("options: legacy host keeps overlay without overlayOptions",
  legacyOpts.overlay === true && legacyOpts.overlayOptions === undefined,
  JSON.stringify(legacyOpts));

i18n.setLocaleSetting("en");

let browser;
try {
  browser = loadTs(`${EXT}/swarm/task-browser.ts`);
} catch (err) {
  check("component: task-browser module loads", false, String(err));
}

if (browser?.TasksBrowserComponent) {
  const theme = {
    fg: (_c, s) => s,
    bold: (s) => s,
    strikethrough: (s) => s,
  };
  const task = {
    id: "t1",
    agent: "a1",
    type: "explore",
    task: "inspect entry points",
    item: "inspect entry points",
    model: "test-model",
    status: "running",
    turns: 1,
    usage: { input: 10, output: 4, cost: 0 },
    outputLines: ["hello from subagent"],
    progressPercent: 20,
    toolCalls: 1,
    estimatedTotalCalls: 4,
    ticks: 0,
  };
  const props = {
    tasks: [task],
    filter: "all",
    selectedTaskId: "t1",
    outputPreview: undefined,
    flashMessage: undefined,
    onSelect() {},
    onToggleFilter() {},
    onRefresh() {},
    onCancel() {},
    onStopConfirmed() {},
    onOpenOutput() {},
  };

  const component = new browser.TasksBrowserComponent(props, theme);
  check("component: captures fullscreen viewport input", component.capturesViewportInput === true);

  component.setViewport(24);
  const fallback = component.render(80);
  check("render: fallback 24-row overlay returns 24 lines", fallback.length === 24, String(fallback.length));
  check("render: english title on fallback host", fallback.join("\n").includes("TASK BROWSER"), fallback[1]);
  check("render: every fallback line fits width 80",
    fallback.every((line) => line.replace(/\x1b\[[0-9;]*m/g, "").length <= 80));

  component.setViewport(40);
  const full = component.render(120);
  check("render: fullscreen host uses reported rows", full.length === 40, String(full.length));
  check("render: fullscreen frame includes task id", full.join("\n").includes("t1"));

  component.setViewport(8);
  const tiny = component.render(80);
  check("render: short viewport uses too-small path", tiny.join("\n").includes("Terminal too small"), tiny[0]);

  i18n.setLocaleSetting("zh-CN");
  component.setViewport(24);
  const zh = component.render(80);
  check("render: zh-CN title", zh.join("\n").includes("任务浏览器"), zh[1]);
  i18n.setLocaleSetting("en");
  component.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
