// Settings → Outreach (Step 6a): footer address, ramp-up start, daily cap, pause switch, today's
// status, and the never-email list. Sending stays off until ENABLE_OUTREACH_SENDING is "on".
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Trash2 } from "lucide-react";

type Status = {
  settings: { rampStartDate: string | null; paused: boolean; pausedReason: string | null; mailingAddress: string | null; dailyCapMax: number };
  sendingSwitchOn: boolean;
  todayLimit: number;
  sentToday: number;
  gmailConnected: boolean;
};
type Suppression = { id: string; email: string; reason: string; reasonLabel: string; note: string | null; createdAt: string };

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

export function OutreachSettings() {
  const { toast } = useToast();
  const { data } = useQuery<Status>({ queryKey: ["/api/outreach/settings"] });
  const { data: suppressions = [] } = useQuery<Suppression[]>({ queryKey: ["/api/outreach/suppressions"] });
  const [address, setAddress] = useState("");
  const [rampStart, setRampStart] = useState("");
  const [cap, setCap] = useState("30");
  const [newEmail, setNewEmail] = useState("");
  useEffect(() => {
    if (!data) return;
    setAddress(data.settings.mailingAddress ?? "");
    setRampStart(data.settings.rampStartDate ?? "");
    setCap(String(data.settings.dailyCapMax));
  }, [data]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/outreach/settings"] });
    queryClient.invalidateQueries({ queryKey: ["/api/outreach/suppressions"] });
  };
  const save = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => (await apiRequest("PUT", "/api/outreach/settings", patch)).json(),
    onSuccess: () => { toast({ title: "Outreach settings saved" }); refresh(); },
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const add = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/outreach/suppressions", { email: newEmail.trim() })).json(),
    onSuccess: () => { setNewEmail(""); toast({ title: "Added to the never-email list" }); refresh(); },
    onError: e => toast({ title: "Not added", description: errorText(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/outreach/suppressions/${id}`)).json(),
    onSuccess: () => refresh(),
    onError: e => toast({ title: "Not removed", description: errorText(e), variant: "destructive" }),
  });

  if (!data) return null;
  const s = data.settings;

  return (
    <Card data-testid="card-outreach-settings">
      <CardHeader>
        <CardTitle>Outreach (cold email)</CardTitle>
        <CardDescription>
          Cold emails go from seann@towngrid.contact through Gmail, never Brevo. Every email gets TownGrid's mailing address, an
          unsubscribe link and "or reply STOP". Nothing sends until the sending switch is on (after the written SEAP approval).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge variant={data.sendingSwitchOn ? "default" : "secondary"}>Sending switch: {data.sendingSwitchOn ? "ON" : "off"}</Badge>
          <Badge variant={data.gmailConnected ? "default" : "secondary"}>Gmail: {data.gmailConnected ? "connected" : "not connected yet (Step 6b)"}</Badge>
          <Badge variant={s.paused ? "destructive" : "secondary"}>{s.paused ? "Paused" : "Not paused"}</Badge>
          <Badge variant="outline">Today: {data.sentToday} sent of {data.todayLimit} allowed</Badge>
        </div>
        {s.paused && s.pausedReason && <p className="text-destructive">{s.pausedReason}</p>}

        <div className="space-y-2">
          <Label>TownGrid's mailing address (shown in every cold email; required by law)</Label>
          <Textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} placeholder="Street or PO box, town, state, zip" data-testid="input-mailing-address" />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1">
            <Label>First sending day (ramp-up starts)</Label>
            <Input type="date" value={rampStart} onChange={e => setRampStart(e.target.value)} />
            <p className="text-xs text-muted-foreground">About 5 a day in week 1, 10 in week 2, 20 in week 3, then the cap. Leave empty until real sending starts.</p>
          </div>
          <div className="space-y-1">
            <Label>Never more than (per day)</Label>
            <Input inputMode="numeric" value={cap} onChange={e => setCap(e.target.value.replace(/\D/g, ""))} />
            <p className="text-xs text-muted-foreground">1 to 30.</p>
          </div>
          <div className="space-y-1">
            <Label>Pause all sending</Label>
            <div className="flex h-9 items-center gap-2">
              <Switch checked={s.paused} onCheckedChange={v => save.mutate({ paused: v })} data-testid="switch-pause-outreach" />
              <span>{s.paused ? "Paused" : "Off"}</span>
            </div>
            <p className="text-xs text-muted-foreground">Also pauses by itself if bounces pass 3%.</p>
          </div>
        </div>
        <Button
          onClick={() => save.mutate({ mailingAddress: address.trim() || null, rampStartDate: rampStart || null, dailyCapMax: Math.min(30, Math.max(1, Number(cap) || 30)) })}
          disabled={save.isPending} data-testid="button-save-outreach"
        >Save</Button>

        <div className="space-y-2 border-t pt-4">
          <h4 className="font-semibold">Never-email list ({suppressions.length})</h4>
          <p className="text-xs text-muted-foreground">
            Addresses here are never emailed again, from any address. Unsubscribes, STOP replies and bounces are added automatically and can't be removed.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input className="h-8 max-w-xs" type="email" placeholder="name@example.com" value={newEmail} onChange={e => setNewEmail(e.target.value)} />
            <Button size="sm" variant="outline" onClick={() => add.mutate()} disabled={add.isPending || !newEmail.trim()}>Add</Button>
          </div>
          {suppressions.length > 0 && (
            <ul className="divide-y rounded-md border">
              {suppressions.map(x => (
                <li key={x.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <span>{x.email} <span className="text-muted-foreground">· {x.reasonLabel} · {new Date(x.createdAt).toLocaleDateString()}</span></span>
                  {x.reason === "added_by_hand" && (
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => remove.mutate(x.id)} aria-label={`Remove ${x.email}`}><Trash2 className="h-4 w-4" /></Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
