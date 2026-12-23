// Adapter: bind the host ExtensionAPI so swarm/background runners can
// report child-session usage through pi.appendUsage() when available.

import {
  appendSubagentUsage,
  buildSubagentUsageRecord,
  type SubagentUsageTotals,
} from "./packages/core/usage/record";

let host: { appendUsage?: (record: any) => void } | null = null;

export function bindUsageHost(pi: { appendUsage?: (record: any) => void } | null): void {
  host = pi;
}

export function reportSubagentUsage(opts: {
  provider?: string;
  model?: string;
  totals: SubagentUsageTotals;
  note?: string;
}): void {
  appendSubagentUsage(host, buildSubagentUsageRecord(opts));
}
