"use client";

import Link from "next/link";
import { ArrowUpRight, RefreshCw, Send } from "lucide-react";
import { checkRoomAction, sendTakeAction } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Badge } from "@/components/ui/badge";
import type { RoomStatus } from "@/lib/kunderom/wire";
import { Section } from "./section";

export interface RoomDeliveries {
  room: { origin: string; name: string } | null;
  takes: { id: string; title: string; sent: { status: RoomStatus; shared: boolean; url: string | null } | null }[];
}
function state(s: { status: RoomStatus; shared: boolean }): ["ok" | "warn" | "info" | "outline", string] {
  if (s.status === "approved") return ["ok", "Client approved"];
  if (s.status === "changes") return ["info", "Change requested"];
  if (s.status === "review") return ["warn", "With the client"];
  return ["outline", s.shared ? "Shared for information" : "Internal draft"];
}

export function RoomSection({ jobId, clientKey, data }: { jobId: string; clientKey: string; data: RoomDeliveries }) {
  const { room, takes } = data;
  if (!room)
    return (
      <Section title="Kunderom" aside={<Badge variant="outline">Not connected</Badge>}>
        <p className="text-[13px] text-muted-foreground">
          Hand approved takes over to the client’s own room.{" "}
          <Link href={`/clients/${clientKey}#kunderom`} className="underline underline-offset-2">
            Connect this client
          </Link>
          .
        </p>
      </Section>
    );
  return (
    <Section title="Kunderom" aside={<Badge variant="ok">{room.name}</Badge>}>
      <div className="flex flex-col gap-4">
        {takes.length ? (
          <ul className="flex flex-col divide-y rounded-lg border">
            {takes.map((t) => {
              const s = t.sent ? state(t.sent) : null;
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1 basis-48 text-[13.5px] font-medium">{t.title}</span>
                  {s ? <Badge variant={s[0]}>{s[1]}</Badge> : null}
                  {t.sent?.url ? (
                    <a href={t.sent.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground hover:text-foreground">
                      Open <ArrowUpRight className="size-3.5" />
                    </a>
                  ) : null}
                  {t.sent ? null : (
                    <ActionButton size="sm" variant="outline" action={() => sendTakeAction(jobId, t.id)}>
                      <Send /> Send to room
                    </ActionButton>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            No approved takes yet. Approve them on the{" "}
            <Link href={`/jobs/${jobId}/outputs/review`} className="underline underline-offset-2">
              review board
            </Link>{" "}
            first.
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-[12.5px] text-muted-foreground">Takes arrive as internal drafts. You share them with the client from Kunderom.</p>
          {takes.some((t) => t.sent) ? (
            <ActionButton size="sm" variant="outline" action={() => checkRoomAction(jobId)}>
              <RefreshCw /> Check for answers
            </ActionButton>
          ) : null}
        </div>
      </div>
    </Section>
  );
}
