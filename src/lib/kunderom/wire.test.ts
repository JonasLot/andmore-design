import assert from "node:assert/strict";
import { test } from "node:test";
import { isRoomKey, newAnswers, parseDelivery, roomOrigin, sourceFor, type RoomDelivery } from "./wire";

const d = (o: Partial<RoomDelivery> = {}): RoomDelivery => ({ takeId: "g1", status: "draft", shared: false, note: null, path: "/kunde/a/dokumenter/b", ...o });

test("the key is only sent over https, or to this machine", () => {
  assert.equal(roomOrigin("https://rom.example.no/kunde/1"), "https://rom.example.no");
  assert.equal(roomOrigin(" http://localhost:3100/ "), "http://localhost:3100");
  for (const bad of ["http://rom.example.no", "http://localhost.evil.no", "https://a:b@x.no", "file:///etc/passwd", "rom.example.no", ""]) assert.equal(roomOrigin(bad), null);
});
test("keys have Kunderom's shape", () => {
  assert.ok(isRoomKey("kr_" + "a".repeat(43)));
  assert.ok(!isRoomKey("sk-" + "a".repeat(43)));
});
test("deliveries from elsewhere or in an unknown shape are ignored", () => {
  const ok = { kilde: sourceFor("g1"), status: "changes", delt: true, kommentar: "Warmer", sti: "/kunde/a/dokumenter/b" };
  assert.deepEqual(parseDelivery(ok), d({ status: "changes", shared: true, note: "Warmer" }));
  for (const bad of [null, {}, { ...ok, kilde: "other:1" }, { ...ok, status: "paid" }, { ...ok, sti: "//evil.no" }]) assert.equal(parseDelivery(bad), null);
});
test("each answer is reported once, and only for takes sent from here", () => {
  const before = { g1: d({ status: "review", shared: true }) };
  const change = d({ status: "changes", note: "Bigger logo" });
  assert.deepEqual(newAnswers(before, [change]), [{ takeId: "g1", kind: "change", body: "Bigger logo" }]);
  assert.deepEqual(newAnswers({ g1: change }, [change]), []);
  assert.deepEqual(newAnswers({ g1: change }, [d({ status: "approved" })]), [{ takeId: "g1", kind: "approve", body: "" }]);
  assert.deepEqual(newAnswers(before, [d({ status: "draft" })]), []);
  assert.deepEqual(newAnswers({}, [change]), []);
});
