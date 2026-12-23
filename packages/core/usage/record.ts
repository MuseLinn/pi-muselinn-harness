// ============================================================
// Subagent usage records for pi.appendUsage() (pure).
//
// pi 1.8+ counts extension-recorded usage in the footer, /session
// stats, and cost totals. Child sessions do not flow through the
// parent message list, so swarm / background runs must report usage
// explicitly. Older pi hosts simply omit appendUsage.
// ============================================================

export interface SubagentUsageTotals {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
}

export interface PiUsageShape {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  totalTokens: number;
  cost: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    total: number;
  };
}

export interface SubagentUsageRecord {
  kind: "subagent";
  provider: string;
  model: string;
  usage: PiUsageShape;
  note?: string;
}

export function emptyUsageTotals(): SubagentUsageTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 };
}

/** Fold one assistant-message usage object into running totals. */
export function addMessageUsage(totals: SubagentUsageTotals, usage: any): SubagentUsageTotals {
  if (!usage || typeof usage !== "object") return totals;
  totals.input += Number(usage.input) || 0;
  totals.output += Number(usage.output) || 0;
  totals.cacheRead += Number(usage.cacheRead) || 0;
  totals.cacheWrite += Number(usage.cacheWrite) || 0;
  const cost = typeof usage.cost === "number" ? usage.cost : Number(usage.cost?.total) || 0;
  totals.cost += cost;
  return totals;
}

export function toPiUsage(totals: SubagentUsageTotals): PiUsageShape {
  const input = totals.input || 0;
  const output = totals.output || 0;
  const cacheRead = totals.cacheRead || 0;
  const cacheWrite = totals.cacheWrite || 0;
  return {
    input,
    output,
    cacheRead,
    cacheWrite,
    totalTokens: input + output + cacheRead + cacheWrite,
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      total: totals.cost || 0,
    },
  };
}

export function buildSubagentUsageRecord(opts: {
  provider?: string;
  model?: string;
  totals: SubagentUsageTotals;
  note?: string;
}): SubagentUsageRecord | undefined {
  const usage = toPiUsage(opts.totals);
  if (usage.totalTokens <= 0 && usage.cost.total <= 0) return undefined;
  return {
    kind: "subagent",
    provider: opts.provider || "unknown",
    model: opts.model || "unknown",
    usage,
    ...(opts.note ? { note: opts.note } : {}),
  };
}

/** Best-effort append; missing host API or throw is ignored. */
export function appendSubagentUsage(
  pi: { appendUsage?: (record: SubagentUsageRecord) => void } | null | undefined,
  record: SubagentUsageRecord | undefined,
): boolean {
  if (!record || typeof pi?.appendUsage !== "function") return false;
  try {
    pi.appendUsage(record);
    return true;
  } catch {
    return false;
  }
}
