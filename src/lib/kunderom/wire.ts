// ===========================================================================
// The connection to Kunderom, the client-facing app. Pure functions, no I/O:
// checking the address, and turning what the client answered into the feedback
// this app already understands.
// ===========================================================================

export type RoomStatus = "draft" | "review" | "changes" | "approved";
export interface RoomDelivery {
  takeId: string;
  status: RoomStatus;
  shared: boolean;
  note: string | null;
  path: string;
}
/** What we last knew about each take we sent, by generation id. */
export type SentTakes = Record<string, Omit<RoomDelivery, "takeId">>;

const PREFIX = "andmore:";
export const sourceFor = (takeId: string) => PREFIX + takeId;

/** The origin of a Kunderom address. The key travels with every call, so plain http is only for this machine. */
export function roomOrigin(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.username || u.password || !(u.protocol === "https:" || (u.protocol === "http:" && local))) return null;
  return u.origin;
}
export const isRoomKey = (v: string) => /^kr_[\w-]{20,100}$/.test(v);

const STATUSES: readonly string[] = ["draft", "review", "changes", "approved"];
/** Reads one delivery from Kunderom's answer. Anything unexpected, or not sent from here, is ignored. */
export function parseDelivery(d: unknown): RoomDelivery | null {
  const x = d as { kilde?: unknown; status?: unknown; delt?: unknown; kommentar?: unknown; sti?: unknown } | null;
  if (!x || typeof x.kilde !== "string" || !x.kilde.startsWith(PREFIX) || typeof x.status !== "string" || !STATUSES.includes(x.status)) return null;
  if (typeof x.sti !== "string" || !/^\/kunde\/[\w-]+\/dokumenter\/[\w-]+$/.test(x.sti)) return null;
  return { takeId: x.kilde.slice(PREFIX.length), status: x.status as RoomStatus, shared: x.delt === true, note: typeof x.kommentar === "string" ? x.kommentar.slice(0, 2000) : null, path: x.sti };
}

export type RoomAnswer = { takeId: string; kind: "approve" | "change"; body: string };
/** The client's new answers since last time. The same answer is never reported twice. */
export function newAnswers(before: SentTakes, now: RoomDelivery[]): RoomAnswer[] {
  return now.flatMap((d): RoomAnswer[] => {
    const old = before[d.takeId];
    if (!old || (old.status === d.status && old.note === d.note)) return [];
    if (d.status === "approved") return [{ takeId: d.takeId, kind: "approve", body: "" }];
    if (d.status === "changes" && d.note) return [{ takeId: d.takeId, kind: "change", body: d.note }];
    return [];
  });
}
