// i18n locale resolution, interpolation, and catalog key parity.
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
const i18n = loadTs(`${EXT}/packages/core/i18n/index.ts`);

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}

check("parity: en and zh-CN catalogs share every key", i18n.catalogsHaveParity().ok, JSON.stringify(i18n.catalogsHaveParity().missing));
check("parity: catalogs are non-empty", i18n.catalogKeys("en").length > 40, String(i18n.catalogKeys("en").length));

check("detect: empty env → en", i18n.detectLocaleFromEnv({}) === "en");
check("detect: LANG=zh_CN.UTF-8 → zh-CN", i18n.detectLocaleFromEnv({ LANG: "zh_CN.UTF-8" }) === "zh-CN");
check("detect: LC_ALL=zh-Hans → zh-CN", i18n.detectLocaleFromEnv({ LC_ALL: "zh-Hans" }) === "zh-CN");
check("detect: LANG=en_US.UTF-8 → en", i18n.detectLocaleFromEnv({ LANG: "en_US.UTF-8" }) === "en");
check("detect: PI_MUSELINN_LOCALE=zh-CN wins over LANG=en",
  i18n.detectLocaleFromEnv({ PI_MUSELINN_LOCALE: "zh-CN", LANG: "en_US.UTF-8" }) === "zh-CN");
check("detect: PI_MUSELINN_LOCALE=en wins over LANG=zh",
  i18n.detectLocaleFromEnv({ PI_MUSELINN_LOCALE: "en", LANG: "zh_CN.UTF-8" }) === "en");

check("resolve: explicit zh-CN ignores env", i18n.resolveLocale("zh-CN", { LANG: "en_US.UTF-8" }) === "zh-CN");
check("resolve: explicit en ignores env", i18n.resolveLocale("en", { LANG: "zh_CN.UTF-8" }) === "en");
check("resolve: auto follows env", i18n.resolveLocale("auto", { LANG: "zh_CN.UTF-8" }) === "zh-CN");

i18n.setLocaleSetting("en");
check("t: english title", i18n.t("browser.title") === "TASK BROWSER");
check("t: interpolates vars", i18n.t("browser.running", { n: 3 }) === "3 running");
check("matchesLabel: english allow once", i18n.matchesLabel("Allow once", "perm.allowOnce"));

i18n.setLocaleSetting("zh-CN");
check("t: chinese title", i18n.t("browser.title") === "任务浏览器");
check("t: chinese interpolation", i18n.t("browser.running", { n: 3 }) === "3 运行中");
check("matchesLabel: chinese allow once", i18n.matchesLabel("允许一次", "perm.allowOnce"));
check("matchesLabel: english still accepted in zh-CN", i18n.matchesLabel("Allow once", "perm.allowOnce"));
check("getLocale: zh-CN", i18n.getLocale() === "zh-CN");

i18n.setLocaleSetting("en");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
