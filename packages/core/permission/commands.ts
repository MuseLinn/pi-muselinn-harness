// ============================================================
// Permission Commands — /mode
// ============================================================

import type { PermissionManager } from './index.ts';
import type { PermissionMode } from './types.ts';
import { modeArgumentCompletions } from '../completions.ts';
import { t } from '../i18n/index.ts';

export function registerPermissionCommands(pi: any, permissionManager: PermissionManager): void {
  pi.registerCommand("mode", {
    description: t("cmd.mode"),
    getArgumentCompletions: (prefix: string) => modeArgumentCompletions(prefix),
    handler: async (args: string, ctx: any) => {
      const arg = (args || "").trim().toLowerCase();

      if (arg === "status" || arg === "") {
        ctx.ui.notify(t("mode.current", { mode: permissionManager.getMode() }), "info");
        return;
      }

      if (arg === "auto" || arg === "yolo" || arg === "manual") {
        const mode = arg as PermissionMode;
        const prevMode = permissionManager.getMode();
        
        if (mode === prevMode) {
          ctx.ui.notify(t("mode.already", { mode }), "info");
          return;
        }

        // Confirm mode switch for safety
        if (mode === 'auto' || mode === 'yolo') {
          const confirmed = await ctx.ui.confirm(
            t("perm.modeSwitch"),
            t("perm.modeSwitchBody", { mode: mode.toUpperCase(), detail: mode === "auto" ? t("perm.modeAutoDetail") : t("perm.modeYoloDetail") }),
            { blockedKind: "permission" },
          );
          if (!confirmed) {
            ctx.ui.notify(t("mode.cancelled"), "info");
            return;
          }
        }

        permissionManager.setMode(mode);
        ctx.ui.setStatus("permission-mode", ctx.ui.theme.fg(
          mode === 'auto' ? 'success' : mode === 'yolo' ? 'warning' : 'accent',
          mode
        ));
        ctx.ui.notify(t("mode.current", { mode: mode.toUpperCase() }), "success");
        return;
      }

      ctx.ui.notify(t("mode.unknown", { mode: arg }), "error");
    },
  });
}
