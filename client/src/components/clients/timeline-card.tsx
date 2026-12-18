// Client page → Timeline (Step 7f): everything that happened with the client, newest first, with who did it.
// Only lines Seann logged by hand can be edited or deleted; automatic lines stay as they happened.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Copy, Pencil, Trash2 } from "lucide-react";
import {
  ACTOR_LABELS, CHANNEL_LABELS, FILTER_LABELS, inFilter, timelineAsText,
  type TimelineChannel, type TimelineDirection, type TimelineEntry, type TimelineFilter,
} from "@shared/timeline";

interface TimelineData { entries: TimelineEntry[]; business: string; startedAt: string; contactCount: number }

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

/** A datetime-local value ("2026-12-18T14:30") for a time, in the browser's own time zone. */
function localInput(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const PAGE = 50;

export function TimelineCard({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const key = [`/api/clients/${clientId}/timeline`];
  const { data } = useQuery<TimelineData>({ queryKey: key });
  const [filter, setFilter] = useState<TimelineFilter>("all");
  const [shown, setShown] = useState(PAGE);
  const [showBefore, setShowBefore] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
  };

  if (!data) return null;
  const list = data.entries.filter(e => inFilter(e, filter));
  const now = list.filter(e => !e.beforeClient);
  const before = list.filter(e => e.beforeClient);

  return (
    <Card data-testid="card-timeline">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Timeline</CardTitle>
            <CardDescription>
              Everything that happened with this client, newest first. Texts from your phone and emails to your own mailbox don't arrive by
              themselves: log them below. Code-like numbers are hidden before saving.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" data-testid="button-timeline-copy"
            onClick={async () => { try { await navigator.clipboard.writeText(timelineAsText(data.business, data.entries)); toast({ title: "Timeline copied", description: "Paste it into ChatGPT or Claude when you want help with this client." }); } catch { toast({ title: "Couldn't copy", variant: "destructive" }); } }}>
            <Copy className="mr-1 h-4 w-4" />Copy as text
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <LogForm clientId={clientId} onSaved={refresh} />

        <div className="flex flex-wrap gap-2">
          {(Object.keys(FILTER_LABELS) as TimelineFilter[]).map(f => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => { setFilter(f); setShown(PAGE); }}>{FILTER_LABELS[f]}</Button>
          ))}
        </div>

        {now.length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}
        {now.length > 0 && <ul className="divide-y rounded-md border">
          {now.slice(0, shown).map(e => editing === e.id
            ? <EditRow key={e.id} clientId={clientId} entry={e} onDone={() => { setEditing(null); refresh(); }} />
            : <Row key={e.id} clientId={clientId} entry={e} onEdit={() => setEditing(e.id)} onDeleted={refresh} />)}
        </ul>}
        {now.length > shown && <Button size="sm" variant="outline" onClick={() => setShown(shown + PAGE)}>Show more ({now.length - shown} older)</Button>}

        {before.length > 0 && (
          <div className="border-t pt-3">
            <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setShowBefore(!showBefore)}>
              {showBefore ? "Hide" : "Show"} before they were a client ({before.length})
            </Button>
            {showBefore && (
              <ul className="mt-2 divide-y rounded-md border opacity-80">
                {before.map(e => <Row key={e.id} clientId={clientId} entry={e} onEdit={() => setEditing(e.id)} onDeleted={refresh} />)}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ clientId, entry: e, onEdit, onDeleted }: { clientId: string; entry: TimelineEntry; onEdit: () => void; onDeleted: () => void }) {
  const { toast } = useToast();
  const del = useMutation({
    mutationFn: async () => (await apiRequest("DELETE", `/api/clients/${clientId}/timeline/${e.id.replace(/^log:/, "")}`)).json(),
    onSuccess: onDeleted,
    onError: err => toast({ title: "Not deleted", description: errorText(err), variant: "destructive" }),
  });
  return (
    <li className="flex gap-3 p-2 text-sm" data-testid="timeline-row">
      <span className="w-28 shrink-0 text-xs text-muted-foreground">{new Date(e.at).toLocaleDateString()}<br />{new Date(e.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{e.title}</span>
          <Badge variant="outline" className="text-xs">{ACTOR_LABELS[e.actor]}</Badge>
        </div>
        {e.text && <p className="whitespace-pre-wrap break-words text-muted-foreground">{e.text}</p>}
      </div>
      {e.editable && (
        <div className="flex shrink-0 gap-1">
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onEdit} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={del.isPending} aria-label="Delete"
            onClick={() => { if (confirm("Delete this line from the timeline?")) del.mutate(); }}><Trash2 className="h-4 w-4" /></Button>
        </div>
      )}
    </li>
  );
}

function Fields({ channel, setChannel, direction, setDirection, when, setWhen, text, setText }: {
  channel: TimelineChannel; setChannel: (c: TimelineChannel) => void;
  direction: TimelineDirection; setDirection: (d: TimelineDirection) => void;
  when: string; setWhen: (w: string) => void; text: string; setText: (t: string) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={channel} onValueChange={v => setChannel(v as TimelineChannel)}>
          <SelectTrigger className="h-8 w-32" data-testid="select-log-channel"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(CHANNEL_LABELS) as TimelineChannel[]).map(c => <SelectItem key={c} value={c}>{CHANNEL_LABELS[c]}</SelectItem>)}</SelectContent>
        </Select>
        {channel !== "note" && (
          <Select value={direction} onValueChange={v => setDirection(v as TimelineDirection)}>
            <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="to_owner">To the owner</SelectItem><SelectItem value="from_owner">From the owner</SelectItem></SelectContent>
          </Select>
        )}
        <Input type="datetime-local" className="h-8 w-52" value={when} max={localInput()} onChange={e => setWhen(e.target.value)} />
      </div>
      <Textarea rows={2} placeholder="Short summary, e.g. Called about the Google postcard; it should arrive next week." value={text} onChange={e => setText(e.target.value)} data-testid="input-log-text" />
    </>
  );
}

function LogForm({ clientId, onSaved }: { clientId: string; onSaved: () => void }) {
  const { toast } = useToast();
  const [channel, setChannel] = useState<TimelineChannel>("call");
  const [direction, setDirection] = useState<TimelineDirection>("to_owner");
  const [when, setWhen] = useState(localInput());
  const [text, setText] = useState("");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/clients/${clientId}/timeline`, {
      channel, direction: channel === "note" ? null : direction, happenedAt: when ? new Date(when).toISOString() : null, text,
    })).json(),
    onSuccess: () => { setText(""); setWhen(localInput()); toast({ title: "Logged" }); onSaved(); },
    onError: e => toast({ title: "Not logged", description: errorText(e), variant: "destructive" }),
  });
  return (
    <div className="space-y-2 rounded-md border p-3" data-testid="timeline-log-form">
      <p className="text-sm font-medium">Log something</p>
      <Fields channel={channel} setChannel={setChannel} direction={direction} setDirection={setDirection} when={when} setWhen={setWhen} text={text} setText={setText} />
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => save.mutate()} disabled={!text.trim() || save.isPending} data-testid="button-log-save">Log it</Button>
        <span className="text-xs text-muted-foreground">Never paste a verification code or a password here.</span>
      </div>
    </div>
  );
}

function EditRow({ clientId, entry, onDone }: { clientId: string; entry: TimelineEntry; onDone: () => void }) {
  const { toast } = useToast();
  const [channel, setChannel] = useState<TimelineChannel>(entry.channel ?? "note");
  const [direction, setDirection] = useState<TimelineDirection>(entry.direction ?? "to_owner");
  const [when, setWhen] = useState(localInput(new Date(entry.at)));
  const [text, setText] = useState(entry.text ?? "");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PATCH", `/api/clients/${clientId}/timeline/${entry.id.replace(/^log:/, "")}`, {
      channel, direction: channel === "note" ? null : direction, happenedAt: when ? new Date(when).toISOString() : null, text,
    })).json(),
    onSuccess: onDone,
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  return (
    <li className="space-y-2 bg-muted/30 p-2">
      <Fields channel={channel} setChannel={setChannel} direction={direction} setDirection={setDirection} when={when} setWhen={setWhen} text={text} setText={setText} />
      <div className="flex gap-2">
        <Button size="sm" onClick={() => save.mutate()} disabled={!text.trim() || save.isPending}>Save</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </li>
  );
}
