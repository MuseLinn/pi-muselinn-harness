// ============================================================
// Plugin MCP server mapping (pure).
//
// muselinn.plugin.json mcpServers entries are mapped onto pi 0.99+
// registerMcpServer() configs: stdio (`command`) or Streamable HTTP
// (`url`). Invalid entries become diagnostics, never throws.
// ============================================================

export interface MappedMcpServer {
  name: string;
  config: Record<string, unknown>;
}

export interface McpMapResult {
  servers: MappedMcpServer[];
  diagnostics: string[];
}

function asStringRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function mapPluginMcpServers(raw: Record<string, unknown> | undefined): McpMapResult {
  const servers: MappedMcpServer[] = [];
  const diagnostics: string[] = [];
  if (!raw || typeof raw !== "object") return { servers, diagnostics };

  for (const [name, entry] of Object.entries(raw)) {
    if (!name.trim()) {
      diagnostics.push("mcp server with empty name skipped");
      continue;
    }
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      diagnostics.push(`mcp server "${name}" is not an object, skipped`);
      continue;
    }
    const e = entry as Record<string, unknown>;
    const command = typeof e.command === "string" ? e.command.trim() : "";
    const url = typeof e.url === "string" ? e.url.trim() : "";
    if (command) {
      const config: Record<string, unknown> = { command };
      if (Array.isArray(e.args)) config.args = e.args.filter((a) => typeof a === "string");
      const env = asStringRecord(e.env);
      if (env) config.env = env;
      if (typeof e.cwd === "string" && e.cwd.trim()) config.cwd = e.cwd;
      if (typeof e.description === "string") config.description = e.description;
      servers.push({ name, config });
      continue;
    }
    if (url) {
      const config: Record<string, unknown> = { url };
      const headers = asStringRecord(e.headers);
      if (headers) config.headers = headers;
      if (typeof e.description === "string") config.description = e.description;
      servers.push({ name, config });
      continue;
    }
    diagnostics.push(`mcp server "${name}" needs command or url, skipped`);
  }
  return { servers, diagnostics };
}
