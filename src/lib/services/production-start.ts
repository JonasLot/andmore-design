import type { JobStatus, Workflow } from "@/lib/domain/types";

/**
 * Whether the operator can start production now. Besides a freshly approved job, a job in QA can be started
 * again when steps were added after the last run: QA would otherwise leave those steps pending for good.
 */
export function productionStart(status: JobStatus, wf: Pick<Workflow, "approvalStatus" | "steps"> | null): { canStart: boolean; pendingSteps: number; reason: string | null } {
  const pendingSteps = wf?.steps.filter((s) => s.status === "pending").length ?? 0;
  const no = (reason: string) => ({ canStart: false, pendingSteps, reason });
  if (!wf || wf.approvalStatus !== "approved") return no("Approve the plan and budget first.");
  if (status !== "approved" && status !== "qa") return no("Production can only start from Approved, or from QA when new steps are waiting.");
  if (!pendingSteps) return no(status === "qa" ? "There are no new steps to run." : "Add at least one step under Workflow first.");
  return { canStart: true, pendingSteps, reason: null };
}
