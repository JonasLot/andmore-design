import "server-only";
import { GET as mockOutput } from "@/app/api/mock-output/[id]/route";
import { deliverableHint, isClientVisible } from "@/lib/agency/portal";
import type { Generation, Job } from "@/lib/domain/types";
import { isRoomKey, newAnswers, parseDelivery, roomOrigin, sourceFor, type RoomDelivery, type SentTakes } from "@/lib/kunderom/wire";
import { getRepo } from "@/lib/repo";
import { adminPasscode } from "@/lib/secrets";
import { decryptSecret, encryptSecret } from "@/lib/secrets/crypto";
import { keyForJob, UNNAMED_KEY } from "./clients";
import { GuardrailError } from "./guardrails";
import { newId } from "./ids";
import { getBrief } from "./intake";
import { addRevision } from "./studio";

// ---------------------------------------------------------------------------
// Kunderom is where the client logs in. This app hands approved takes over as internal
// drafts and reads back what the client answered. It can never share, send or change
// anything there: the key opens one room, and Kunderom's database enforces the rest.
// ---------------------------------------------------------------------------

const now = () => new Date().toISOString();
const roomName = (clientKey: string) => `kunderom:${clientKey}`;
const sentName = (jobId: string) => `kunderom-sent:${jobId}`;
type Room = { origin: string; key: string; name: string };

async function getRoom(clientKey: string): Promise<Room | null> {
  const pass = adminPasscode();
  const row = pass ? (await getRepo().listSecrets()).find((s) => s.name === roomName(clientKey)) : undefined;
  const plain = row && pass ? decryptSecret(row.value, pass) : null;
  if (!plain) return null;
  try {
    return JSON.parse(plain) as Room;
  } catch {
    return null;
  }
}
async function getSent(jobId: string): Promise<SentTakes> {
  try {
    return JSON.parse((await getRepo().getSetting(sentName(jobId))) ?? "{}") as SentTakes;
  } catch {
    return {};
  }
}

async function call(room: Pick<Room, "origin" | "key">, body?: FormData) {
  let res: Response;
  try {
    // A redirect could carry the key somewhere else, so it is refused.
    res = await fetch(`${room.origin}/api/leveranser`, { method: body ? "POST" : "GET", body, headers: { authorization: `Bearer ${room.key}` }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new GuardrailError(`No answer from Kunderom at ${room.origin}. Is it running?`);
  }
  if (res.status === 401) throw new GuardrailError("Kunderom did not accept the key. It may have been closed. Make a new one under Tilgang in the room.");
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) throw new GuardrailError(typeof data?.error === "string" ? `Kunderom: ${data.error}` : `Kunderom answered with an error (${res.status}).`);
  return data;
}

/** Whether a client is connected. Never returns the key. */
export async function roomStatus(clientKey: string) {
  const room = await getRoom(clientKey);
  return { canConnect: adminPasscode() !== null && clientKey !== UNNAMED_KEY, room: room ? { origin: room.origin, name: room.name } : null };
}

export async function connectRoom(clientKey: string, address: string, key: string): Promise<string> {
  const pass = adminPasscode();
  if (!pass) throw new GuardrailError("Set ADMIN_PASSCODE first. The key is stored encrypted with it.");
  if (clientKey === UNNAMED_KEY) throw new GuardrailError("Give the jobs a client name first.");
  const origin = roomOrigin(address);
  if (!origin) throw new GuardrailError("Use an address that starts with https://, or http://localhost while testing.");
  if (!isRoomKey(key.trim())) throw new GuardrailError("That is not a Kunderom key. It starts with kr_.");
  const data = await call({ origin, key: key.trim() });
  if (typeof data.rom !== "string") throw new GuardrailError("Unexpected answer. Check that the address is Kunderom.");
  const room: Room = { origin, key: key.trim(), name: data.rom.slice(0, 200) };
  await getRepo().upsertSecret(roomName(clientKey), encryptSecret(JSON.stringify(room), pass));
  return room.name;
}
export async function disconnectRoom(clientKey: string) {
  await getRepo().deleteSecret(roomName(clientKey));
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav" };
async function takeFile(take: Generation, name: string): Promise<File> {
  const url = take.outputUrl!;
  const asset = url.match(/^\/api\/asset\/([\w-]+)$/);
  let bytes: Uint8Array<ArrayBuffer> | null = null;
  let mime = "";
  if (asset) {
    const stored = await getRepo().getAsset(asset[1]);
    if (stored && stored.jobId === take.jobId) [bytes, mime] = [new Uint8Array(Buffer.from(stored.data, "base64")), stored.mime];
  } else if (url.startsWith("/api/mock-output/")) {
    const res = await mockOutput(new Request("http://localhost"), { params: Promise.resolve({ id: take.id }) } as RouteContext<"/api/mock-output/[id]">);
    if (res.ok) [bytes, mime] = [new Uint8Array(await res.arrayBuffer()), "image/svg+xml"];
  }
  if (!bytes) throw new GuardrailError("This take was never copied into the app, so there is no file to send.");
  const ext = EXT[mime.split(";")[0]];
  if (!ext) throw new GuardrailError(`Kunderom does not take files of type ${mime}.`);
  return new File([bytes], `${name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 100) || "delivery"}.${ext}`, { type: mime });
}

async function titleFor(take: Generation, job: Job): Promise<string> {
  const [brief, wf] = await Promise.all([getBrief(job.id), getRepo().getCurrentWorkflow(job.id)]);
  const id = deliverableHint(take, wf);
  return `${brief?.deliverables.find((d) => d.id === id)?.title ?? job.title}, version ${take.attempt}`;
}

/** Approved takes, and where each one stands in the room. */
export async function roomDeliveries(job: Job, generations: Generation[]) {
  const [status, sent] = await Promise.all([roomStatus(keyForJob(job)), getSent(job.id)]);
  const takes = await Promise.all(
    generations.filter(isClientVisible).map(async (g) => ({ id: g.id, title: await titleFor(g, job), sent: sent[g.id] ? { status: sent[g.id].status, shared: sent[g.id].shared, url: status.room ? status.room.origin + sent[g.id].path : null } : null })),
  );
  return { ...status, takes };
}

export async function sendTake(jobId: string, takeId: string): Promise<void> {
  const repo = getRepo();
  const [job, take] = await Promise.all([repo.getJob(jobId), repo.getGeneration(takeId)]);
  if (!job || !take || take.jobId !== jobId) throw new GuardrailError("Take not found.");
  if (!isClientVisible(take)) throw new GuardrailError("Approve the take on the review board first.");
  const room = await getRoom(keyForJob(job));
  if (!room) throw new GuardrailError("Connect this client to a room first.");
  const title = await titleFor(take, job);
  const form = new FormData();
  form.set("kilde", sourceFor(take.id));
  form.set("tittel", title);
  form.set("fil", await takeFile(take, title));
  const d = parseDelivery(await call(room, form));
  if (!d || d.takeId !== take.id) throw new GuardrailError("Unexpected answer from Kunderom. Check the room before you send again.");
  await repo.transaction(async () => {
    const sent = await getSent(jobId);
    if (sent[take.id]) return; // it was there already: “Check for answers” picks up any change
    await remember(jobId, { ...sent, [take.id]: strip(d) });
    await repo.insertActivity({ id: newId("ev"), jobId, actor: "operator", message: `Sent “${title}” to ${room.name}'s room as an internal draft.`, createdAt: now() });
  });
}

const strip = ({ status, shared, note, path }: RoomDelivery) => ({ status, shared, note, path });
const remember = (jobId: string, sent: SentTakes) => getRepo().setSetting(sentName(jobId), JSON.stringify(sent));

/** Reads what the client has answered. A change request goes the same way as one from the client link, so the budget rules apply unchanged. */
export async function checkAnswers(jobId: string): Promise<number> {
  const repo = getRepo();
  const job = await repo.getJob(jobId);
  if (!job) throw new GuardrailError("Job not found.");
  const room = await getRoom(keyForJob(job));
  if (!room) throw new GuardrailError("Connect this client to a room first.");
  const data = await call(room);
  const all = (Array.isArray(data.leveranser) ? data.leveranser : []).map(parseDelivery).filter((d) => d !== null);
  return repo.transaction(async () => {
    const sent = await getSent(jobId);
    const mine = all.filter((d) => sent[d.takeId]);
    const answers = newAnswers(sent, mine);
    for (const a of answers) {
      let revisionId: string | null = null;
      const take = await repo.getGeneration(a.takeId);
      if (a.kind === "change" && job.status === "qa" && take) {
        try {
          revisionId = await addRevision(jobId, a.body, deliverableHint(take, await repo.getCurrentWorkflow(jobId)));
        } catch (err) {
          if (!(err instanceof GuardrailError)) throw err; // the answer is kept, just not turned into a revision
        }
      }
      await repo.insertClientFeedback({ id: newId("cf"), jobId, kind: a.kind, ref: a.takeId, body: a.body, revisionId, createdAt: now() });
      await repo.insertActivity({ id: newId("ev"), jobId, actor: "system", message: a.kind === "approve" ? "Client approved a delivery in Kunderom." : `Client asked for a change in Kunderom: “${a.body.slice(0, 80)}”`, createdAt: now() });
    }
    await remember(jobId, { ...sent, ...Object.fromEntries(mine.map((d) => [d.takeId, strip(d)])) });
    return answers.length;
  });
}
