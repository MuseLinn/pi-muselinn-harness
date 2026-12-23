import { t } from "./index.ts";

/** Localized approval title for permission dialogs. */
export function localizedApprovalTitle(toolName: string): string {
  switch (toolName) {
    case "bash": return t("perm.bash");
    case "edit": return t("perm.edit");
    case "write": return t("perm.write");
    case "read": return t("perm.read");
    case "grep": return t("perm.grep");
    case "find": return t("perm.find");
    case "ls": return t("perm.ls");
    case "ask_user_question": return t("perm.ask");
    case "todo_list": return t("perm.todo");
    case "cron_create": return t("perm.cronCreate");
    case "cron_delete": return t("perm.cronDelete");
    default: return t("perm.runTool", { tool: toolName });
  }
}
