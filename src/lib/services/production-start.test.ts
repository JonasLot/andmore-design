import { test } from "node:test";
import assert from "node:assert/strict";
import type { Workflow, WorkflowStep } from "@/lib/domain/types";
import { productionStart } from "./production-start";

const wf = (...statuses: WorkflowStep["status"][]) => ({ approvalStatus: "approved", steps: statuses.map((status) => ({ status })) }) as Workflow;

test("an approved plan with steps can start", () => {
  assert.equal(productionStart("approved", wf("pending")).canStart, true);
});

test("an empty plan cannot start, so it never falls straight through to QA", () => {
  assert.equal(productionStart("approved", wf()).canStart, false);
});

test("a step added in QA can be started", () => {
  assert.deepEqual(productionStart("qa", wf("done", "pending")), { canStart: true, pendingSteps: 1, reason: null });
  assert.equal(productionStart("qa", wf("done")).canStart, false);
});

test("never without an approved plan, while generating, or after delivery", () => {
  assert.equal(productionStart("approved", { ...wf("pending"), approvalStatus: "pending" }).canStart, false);
  assert.equal(productionStart("generating", wf("pending")).canStart, false);
  assert.equal(productionStart("delivered", wf("pending")).canStart, false);
  assert.equal(productionStart("qa", null).canStart, false);
});
