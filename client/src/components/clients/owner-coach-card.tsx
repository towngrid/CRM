// Client page → Owner coach (Step 7d): the owner's one current step as a ready-to-send message.
// Nothing is sent from the CRM: Seann copies it, sends it from his phone or email, then clicks "I sent it".
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { COACH_KIND_LABELS, type CoachKind } from "@shared/coach";

interface Offer {
  kind: CoachKind; itemId: string | null; itemTitle: string | null; why: string; key: string;
  approved: boolean; missing: string | null; versions: { text: string; held: string | null }[]; suggested: number;
}
interface CoachData {
  active: boolean; status: string; offers: Offer[];
  waiting: { id: string; title: string; since: string | null }[];
  counts: { done: number; total: number };
  history: { id: string; coachKind: string | null; text: string | null; createdAt: string; skipped: boolean; itemTitle: string | null }[];
}

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const daysSince = (d: string | null) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000) : null);

export function OwnerCoachCard({ clientId }: { clientId: string }) {
  const { data } = useQuery<CoachData>({ queryKey: [`/api/clients/${clientId}/coach`] });
  const [showHistory, setShowHistory] = useState(false);
  if (!data) return null;
  return (
    <Card data-testid="card-owner-coach">
      <CardHeader>
        <CardTitle>Owner coach</CardTitle>
        <CardDescription>
          One small step at a time for the owner. Copy the message, send it yourself from your phone or email, then click <b>I sent it</b>.
          Nothing is sent from the CRM. Owner steps done: {data.counts.done} of {data.counts.total}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!data.active && <p className="text-sm text-muted-foreground">The coach is off while this client is {data.status}.</p>}
        {data.active && data.offers.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {data.waiting.length
              ? <>Nothing to send right now. Waiting on the owner: {data.waiting.map(w => `${w.title}${daysSince(w.since) != null ? ` (asked ${daysSince(w.since)} day${daysSince(w.since) === 1 ? "" : "s"} ago)` : ""}`).join("; ")}.</>
              : data.counts.total ? "Nothing to send right now. Every owner step is done or skipped." : "This client has no owner steps on the checklist."}
          </p>
        )}
        {data.offers.map(o => <OfferBox key={`${o.kind}-${o.itemId}`} clientId={clientId} offer={o} />)}
        {data.history.length > 0 && (
          <div className="border-t pt-3">
            <Button variant="link" className="h-auto p-0 text-sm" onClick={() => setShowHistory(!showHistory)}>
              {showHistory ? "Hide" : "Show"} messages sent ({data.history.length})
            </Button>
            {showHistory && (
              <ul className="mt-2 space-y-2 text-sm">
                {data.history.map(h => (
                  <li key={h.id} className="rounded-md border p-2">
                    <p className="text-xs text-muted-foreground">
                      {new Date(h.createdAt).toLocaleDateString()} · {COACH_KIND_LABELS[(h.coachKind ?? "ask") as CoachKind]?.replace(/ \(.*\)/, "")}
                      {h.itemTitle && ` · ${h.itemTitle}`}{h.skipped && " · skipped, not sent"}
                    </p>
                    {h.text && <p className="whitespace-pre-wrap">{h.text}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OfferBox({ clientId, offer }: { clientId: string; offer: Offer }) {
  const { toast } = useToast();
  const [channel, setChannel] = useState<"text" | "email">("text");
  const [v, setV] = useState(Math.min(offer.suggested, Math.max(0, offer.versions.length - 1)));
  const current = offer.versions[v];
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}/coach`] });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}`] });
    queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}/timeline`] });
  };
  const send = useMutation({
    mutationFn: async (skip: boolean) => (await apiRequest("POST", `/api/clients/${clientId}/coach/sent`, { kind: offer.kind, itemId: offer.itemId, version: v, skip, channel })).json(),
    onSuccess: (_r, skip) => { toast({ title: skip ? "Skipped" : "Saved to the client's history", description: skip ? undefined : (offer.kind === "ask" || offer.kind === "welcome") ? "The step is now waiting on the owner." : undefined }); refresh(); },
    onError: e => { toast({ title: "Not saved", description: errorText(e), variant: "destructive" }); refresh(); },
  });
  const blocked = !offer.approved || !current || !!current.held;
  const label = offer.kind === "progress_none" ? "Progress so far" : COACH_KIND_LABELS[offer.kind].replace(/ \(.*\)/, "");

  return (
    <div className="space-y-2 rounded-md border p-3" data-testid={`coach-offer-${offer.kind}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={offer.kind === "done" ? "default" : "secondary"}>{label}</Badge>
        {offer.itemTitle && <span className="text-sm font-medium">{offer.itemTitle}</span>}
        <span className="text-xs text-muted-foreground">{offer.why}</span>
        {!offer.approved && <Badge variant="outline" className="border-amber-400 text-amber-700">Not approved yet</Badge>}
      </div>
      {offer.missing ? (
        <p className="text-sm text-amber-700">There's no {offer.missing} in Settings → Coach messages yet.</p>
      ) : (
        <>
          <p className="whitespace-pre-wrap rounded bg-muted/50 p-2 text-sm" data-testid="text-coach-message">{current?.text}</p>
          {current?.held && <p className="text-sm text-amber-700">Held: {current.held}. Nothing can be copied until it's fixed.</p>}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {offer.versions.length > 1 && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setV((v - 1 + offer.versions.length) % offer.versions.length)} aria-label="Previous version"><ChevronLeft className="h-4 w-4" /></Button>
            Version {String.fromCharCode(65 + v)} of {offer.versions.length}
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setV((v + 1) % offer.versions.length)} aria-label="Next version"><ChevronRight className="h-4 w-4" /></Button>
          </span>
        )}
        <Button size="sm" variant="outline" disabled={blocked} data-testid="button-coach-copy"
          onClick={async () => { try { await navigator.clipboard.writeText(current!.text); toast({ title: "Copied", description: "Paste it into a text or email to the owner." }); } catch { toast({ title: "Copy it from the box above" }); } }}>
          <Copy className="mr-1 h-4 w-4" />Copy
        </Button>
        <span className="text-xs text-muted-foreground">Sent by</span>
        <Select value={channel} onValueChange={c => setChannel(c as "text" | "email")}>
          <SelectTrigger className="h-8 w-24" data-testid="select-coach-channel"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="text">Text</SelectItem><SelectItem value="email">Email</SelectItem></SelectContent>
        </Select>
        <Button size="sm" disabled={blocked || send.isPending} onClick={() => send.mutate(false)} data-testid="button-coach-sent">I sent it</Button>
        <Button size="sm" variant="ghost" disabled={send.isPending} onClick={() => send.mutate(true)} data-testid="button-coach-skip">Skip this one</Button>
      </div>
    </div>
  );
}
