"use client";

import * as React from "react";
import { DoorOpen, Loader2 } from "lucide-react";
import { connectRoomAction, disconnectRoomAction } from "@/app/actions";
import { ActionButton, InlineError, useServerAction } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RoomForm({ clientKey, room, canConnect }: { clientKey: string; room: { origin: string; name: string } | null; canConnect: boolean }) {
  const { pending, error, exec } = useServerAction();
  if (room)
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px]">
          Connected to <span className="font-medium">{room.name}</span>
          <span className="block text-[12px] text-muted-foreground">{room.origin}. Check that this is the right client before you send anything.</span>
        </p>
        <ActionButton size="sm" variant="ghost" action={() => disconnectRoomAction(clientKey)} confirm="Disconnect this room? What you have sent stays there.">
          Disconnect
        </ActionButton>
      </div>
    );
  if (!canConnect)
    return (
      <p className="text-[13px] text-muted-foreground">
        To connect a room, the jobs need a client name, and <code className="rounded bg-muted px-1">ADMIN_PASSCODE</code> (12+ characters) must be set in <code className="rounded bg-muted px-1">.env.local</code>. The key is stored encrypted with it.
      </p>
    );
  return (
    <form
      className="flex flex-col gap-3"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        exec(() => connectRoomAction(clientKey, String(f.get("address")), String(f.get("key"))));
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room-address">Address of Kunderom</Label>
        <Input id="room-address" name="address" type="url" required defaultValue="http://localhost:3100" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room-key">Key for this client’s room</Label>
        <Input id="room-key" name="key" type="password" required autoComplete="off" spellCheck={false} placeholder="kr_…" />
        <p className="text-[12px] text-muted-foreground">Make one in Kunderom: open the client, then Tilgang, then Ny nøkkel.</p>
      </div>
      <InlineError error={error} />
      <Button type="submit" size="sm" className="w-fit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <DoorOpen />} Connect room
      </Button>
    </form>
  );
}
