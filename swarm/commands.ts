// ============================================================
// Swarm Mode — Slash Commands
// ============================================================

import type { AutocompleteItem } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  swarmState,
  setCancelPending,
  setCancelTimer,
  setSwarmCancelled,
  setSavedSwarmState,
} from "../packages/core/swarm/types";
import { TasksBrowserComponent, TasksBrowserProps } from "./task-browser";
import { UserCancellationError } from "./subagent";
import { validateSwarmResume } from "../packages/core/swarm/resume-guard";
import { swarmArgumentCompletions } from "../packages/core/completions";
import { t } from "../packages/core/i18n/index";
import {
  detectTaskBrowserHost,
  resolveBrowserRows,
  taskBrowserCustomOptions,
} from "../packages/core/swarm/task-browser-layout";

/**
 * Open the Kimi Code-style 3-panel Task Browser overlay.
 * Shared by the /tasks command and the ctrl+shift+t shortcut.
 *
 * Single destroy path for every overlay exit (ESC/q, onCancel, stop
 * confirm, pi-side close): clears the 1s refresh interval AND the
 * component's 5s stop-confirmation timer. Idempotent.
 */
export async function openTaskBrowser(ctx: ExtensionContext): Promise<void> {
  const theme = ctx.ui.theme;
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  let component: TasksBrowserComponent | null = null;

  // Persistent state managed by the launcher
  let filter: "all" | "active" = "all";
  let selectedTaskId: string | undefined;
  let outputPreview: string | undefined;
  let flashMessage: string | undefined;

  const cleanup = () => {
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    component?.dispose();
    component = null; // Prevent a late refresh tick from touching setProps
  };

  // Helper to build props with current state + live tasks
  function buildProps(done: (v?: any) => void): TasksBrowserProps {
    return {
      tasks: swarmState.currentSwarm?.tasks || [],
      filter,
      selectedTaskId,
      outputPreview,
      flashMessage,
      onSelect: (taskId: string) => { selectedTaskId = taskId; },
      onToggleFilter: () => {
        filter = filter === "all" ? "active" : "all";
      },
      onRefresh: () => { /* timer handles refresh */ },
      onCancel: () => { done(undefined); },
      onStopConfirmed: (taskId: string) => {
        // Abort the session for this task — surface failures instead of swallowing
        if (swarmState.activeSessions) {
          const entry = swarmState.activeSessions.get(taskId);
          if (entry) entry.session.abort().catch((e: unknown) => {
            const msg = e instanceof Error ? e.message : String(e);
            try { ctx.ui.notify(t("browser.abortFailed", { id: taskId, error: msg }), "error"); } catch { console.error(`[swarm] abort failed for ${taskId}:`, msg); }
          });
        }
      },
      onOpenOutput: (taskId: string) => {
        const s = swarmState.currentSwarm;
        if (!s) return;
        const task = s.tasks.find(t => t.id === taskId);
        if (!task) return;
        // Use real output from task.outputLines
        outputPreview = task.outputLines?.join("\n") || t("browser.noOutputDetail", { id: task.id, status: task.status, model: task.model });
      },
    };
  }

  try {
    await ctx.ui.custom(
      (_tui, _theme, kb, done) => {
        // Create component on first render; hand it pi's keybindings so
        // named keys (tui.select.up/down/confirm/cancel/pageUp/pageDown)
        // honor user overrides.
        if (!component) {
          component = new TasksBrowserComponent(buildProps(done), theme);
        }
        component.setKeybindings(kb);
        const host = detectTaskBrowserHost({ tui: _tui });
        component.setViewport(resolveBrowserRows(host));

        // Auto-refresh every 1s — push latest state + tasks, but only when
        // something visible actually changed (fingerprint gate, same design
        // as the swarm widget). Unchanged ticks skip setProps entirely and
        // never touch the TUI; changed ticks use requestRender (diffed
        // repaint) instead of invalidate (full repaint), so the overlay
        // rides pi's differential renderer.
        let lastTickFp: string | null = null;
        refreshTimer = setInterval(() => {
          if (!component) return;
          const tasks = swarmState.currentSwarm?.tasks || [];
          let fp = `${filter}:${selectedTaskId ?? ""}:${outputPreview?.length ?? 0}:${flashMessage ?? ""}`;
          for (const t of tasks) {
            fp += `#${t.id}:${t.status}:${t.toolCalls}/${t.estimatedTotalCalls}:${t.currentAction ?? ""}:${(t.outputLines || []).length}`;
          }
          if (fp === lastTickFp) return;
          lastTickFp = fp;
          component.setProps(buildProps(done));
          _tui?.requestRender?.();
        }, 1000);

        return {
          capturesViewportInput: true,
          render: (width: number) => {
            const live = detectTaskBrowserHost({ tui: _tui });
            component!.setViewport(resolveBrowserRows(live));
            return component!.render(width);
          },
          invalidate: () => component?.invalidate(),
          handleInput: (data: string) => {
            // Let the component consume input first while its output
            // viewer is open or a stop confirmation is pending, so
            // ESC/q close the viewer / cancel the confirmation instead
            // of closing the whole overlay.
            if (component?.wantsInput()) {
              component.handleInput(data);
              return;
            }
            if (data === "\x1b" || data.toLowerCase() === "q") {
              // done() → pi close() → wrapper.dispose() → cleanup()
              done(undefined);
              return;
            }
            if (component) component.handleInput(data);
          },
          // pi calls dispose() on every close path (resolve/reject of
          // ctx.ui.custom), so this is the single reliable destroy hook.
          dispose: () => { cleanup(); },
        };
      },
      taskBrowserCustomOptions(detectTaskBrowserHost({ tui: null }), t("browser.blocked")),
    );
  } finally {
    // Backstop: factory threw or custom() rejected before dispose ran.
    cleanup();
  }
}

export function registerCommands(pi: ExtensionAPI): void {
  // ============================================================
  // /swarm - Main swarm control
  // ============================================================
  pi.registerCommand("swarm", {
    description: t("cmd.swarm"),
    getArgumentCompletions: (prefix: string): AutocompleteItem[] | null =>
      swarmArgumentCompletions(prefix),
    handler: async (args, ctx) => {
      const arg = (args || "").trim().toLowerCase();

      if (arg === "on") {
        // Load on-demand from state
        const { default: state } = await import("../state");
        state.swarmEnabled = true;
        ctx.ui.setStatus("swarm-mode", ctx.ui.theme.fg("accent", "swarm"));
        ctx.ui.notify(t("swarm.on"), "success");
      } else if (arg === "off") {
        const { default: state } = await import("../state");
        state.swarmEnabled = false;
        ctx.ui.setStatus("swarm-mode", undefined);
        ctx.ui.notify(t("swarm.off"), "info");
      } else if (arg === "status") {
        const { default: state } = await import("../state");
        let msg = t("swarm.status", { state: state.swarmEnabled ? "ON ✓" : "OFF ✗" });
        if (swarmState.savedSwarmState) {
          const completed = swarmState.savedSwarmState.completedItems.length;
          const total = swarmState.savedSwarmState.items.length;
          msg += `  |  ${t("swarm.resumeAvailable", { done: completed, total })}`;
        }
        ctx.ui.notify(msg, "info");
      } else {
        // Treat as quick task — parse and dispatch
        ctx.ui.notify(t("swarm.quick", { task: arg }), "info");
      }
    },
  });

  // ============================================================
  // /cancel - Two-step cancellation
  // ============================================================
  pi.registerCommand("cancel", {
    description: t("cmd.cancel"),
    handler: async (args, ctx) => {
      if ((args || "").trim() === "--force") {
        setCancelPending(false);
        if (swarmState.cancelTimer) { clearTimeout(swarmState.cancelTimer); setCancelTimer(null); }
        setSwarmCancelled(true);
        // Abort via parent controller → propagates to all children
        if (swarmState.globalAbortController && !swarmState.globalAbortController.signal.aborted) {
          swarmState.globalAbortController.abort(new UserCancellationError());
        }
        ctx.ui.notify(t("swarm.cancelled"), "warning");
        return;
      }

      if (swarmState.cancelPending) {
        setCancelPending(false);
        if (swarmState.cancelTimer) { clearTimeout(swarmState.cancelTimer); setCancelTimer(null); }
        setSwarmCancelled(true);
        if (swarmState.globalAbortController && !swarmState.globalAbortController.signal.aborted) {
          swarmState.globalAbortController.abort(new UserCancellationError());
        }
        ctx.ui.notify(t("swarm.cancelled"), "warning");
      } else {
        setCancelPending(true);
        ctx.ui.notify(t("swarm.cancelAgain"), "warning");
        setCancelTimer(
          setTimeout(() => {
            setCancelPending(false);
            setCancelTimer(null);
          }, 10_000),
        );
      }
    },
  });

  // ============================================================
  // /swarm-resume - Resume interrupted swarm
  // ============================================================
  pi.registerCommand("swarm-resume", {
    description: t("cmd.swarmResume"),
    handler: async (_args, ctx) => {
      // Ownership + idle validation (kimi agent.ts:302 parity): there must
      // be a saved interrupted swarm with remaining items, and no other
      // swarm may be in flight right now.
      const verdict = validateSwarmResume(swarmState.savedSwarmState, swarmState.currentSwarm);
      if (!verdict.ok) {
        ctx.ui.notify(verdict.reason ?? t("swarm.cannotResume"), verdict.reason?.includes("already running") ? "warning" : "info");
        if (verdict.reason?.includes("Nothing to resume")) setSavedSwarmState(null);
        return;
      }

      const ss = swarmState.savedSwarmState!;
      const { name, modelTier, subagentType, promptTemplate, maxConcurrency } = ss;
      const pendingItems = verdict.pendingItems;

      setSavedSwarmState(null);

      const itemsStr = pendingItems.map((i) => `"${i}"`).join(", ");
      ctx.ui.notify(
        t("swarm.resuming", { name, left: pendingItems.length, total: ss.items.length }),
        "info",
      );

      pi.sendUserMessage(
        `Continue the interrupted swarm. Use agent_swarm with description="${name}", prompt_template="${promptTemplate}", items=[${itemsStr}], subagent_type="${subagentType}", model_tier="${modelTier}", max_concurrency=${maxConcurrency}`,
      );
    },
  });

  // ============================================================
  // /tasks - Kimi Code-style Task Browser (Component architecture)
  // ============================================================
  pi.registerCommand("tasks", {
    description: t("cmd.tasks"),
    handler: async (_args, ctx) => {
      await openTaskBrowser(ctx);
    },
  });

  // ============================================================
  // ctrl+shift+t — open the Task Browser from anywhere.
  // (ctrl+t is pi's built-in "toggle thinking blocks" and reserved,
  // so pi would skip it; ctrl+shift+t is free.) Registration is
  // best-effort: any failure degrades to a warning, never a load error.
  // ============================================================
  try {
    pi.registerShortcut("ctrl+shift+t", {
      description: "Open the swarm task browser",
      handler: async (ctx) => {
        try {
          await openTaskBrowser(ctx);
        } catch (e) {
          console.warn("[swarm] ctrl+shift+t task browser failed:", e);
        }
      },
    });
  } catch (e) {
    console.warn("[swarm] registerShortcut(ctrl+shift+t) unavailable, skipping:", e);
  }

}
