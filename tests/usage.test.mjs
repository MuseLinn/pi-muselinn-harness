// Subagent usage record helpers (pure).
const {
  addMessageUsage,
  emptyUsageTotals,
  toPiUsage,
  buildSubagentUsageRecord,
  appendSubagentUsage,
} = await import("../packages/core/usage/record.ts");
const { stringEnum } = await import("../packages/core/schema/enum.ts");

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}

{
  const totals = emptyUsageTotals();
  addMessageUsage(totals, { input: 10, output: 4, cacheRead: 2, cacheWrite: 1, cost: { total: 0.12 } });
  addMessageUsage(totals, { input: 3, output: 1, cost: 0.03 });
  check("aggregates tokens", totals.input === 13 && totals.output === 5 && totals.cacheRead === 2);
  check("aggregates cost", Math.abs(totals.cost - 0.15) < 1e-9);
  const usage = toPiUsage(totals);
  check("pi usage totalTokens", usage.totalTokens === 21);
  check("pi usage cost.total", Math.abs(usage.cost.total - 0.15) < 1e-9);
}

{
  const empty = buildSubagentUsageRecord({ totals: emptyUsageTotals(), model: "x" });
  check("empty usage skipped", empty === undefined);
  const rec = buildSubagentUsageRecord({
    provider: "anthropic",
    model: "claude",
    totals: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, cost: 0.01 },
    note: "explore:001",
  });
  check("record shape", rec?.kind === "subagent" && rec.provider === "anthropic" && rec.note === "explore:001");
}

{
  const calls = [];
  const ok = appendSubagentUsage({ appendUsage: (r) => calls.push(r) }, {
    kind: "subagent", provider: "p", model: "m",
    usage: toPiUsage({ input: 1, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 }),
  });
  check("appendUsage invoked", ok && calls.length === 1);
  check("missing host API", appendSubagentUsage({}, { kind: "subagent", provider: "p", model: "m", usage: toPiUsage({ input: 1, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 }) }) === false);
}

{
  const schema = stringEnum(["explore", "plan", "coder"], { default: "coder" });
  check("string enum shape", schema.enum?.join(",") === "explore,plan,coder" && schema.default === "coder");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
