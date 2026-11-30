// Settings → Outreach (Step 6a): footer address, ramp-up start, daily cap, pause switch, today's
// status, and the never-email list. Step 6b: the Gmail connection, a test email and the reply check. Sending stays off until ENABLE_OUTREACH_SENDING is "on".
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
  gmail: {
    clientConfigured: boolean; connected: boolean; email: string | null; connectedAt: string | null;
    lastCheckedAt: string | null; lastError: string | null; testRecipients: string[];
  };
};

const CONNECT_MESSAGES: Record<string, { title: string; description?: string; bad?: boolean }> = {
  connected: { title: "Gmail connected", description: "Replies to outreach emails will now appear in the Inbox." },
  cancelled: { title: "Gmail not connected", description: "You pressed Cancel on Google's page.", bad: true },
  "wrong-account": { title: "Wrong Google account", description: "Sign in as seann@towngrid.contact. Other addresses can't send outreach.", bad: true },
  "missing-permission": { title: "Gmail not connected", description: "Tick both boxes on Google's page (send and read email), then try again.", bad: true },
  "no-refresh-token": { title: "Gmail not connected", description: "Google didn't give lasting access. Press Connect Gmail again.", bad: true },
  "not-configured": { title: "Gmail not set up", description: "GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET aren't in Railway yet.", bad: true },
  failed: { title: "Gmail not connected", description: "Something went wrong. Press Connect Gmail to try again.", bad: true },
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
  const [testTo, setTestTo] = useState("");
  // Coming back from Google's sign-in page: say how it went, then tidy the address bar.
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("gmail");
    if (!result) return;
    const m = CONNECT_MESSAGES[result] ?? CONNECT_MESSAGES.failed;
    toast({ title: m.title, description: m.description, variant: m.bad ? "destructive" : undefined });
    window.history.replaceState(null, "", window.location.pathname + "#outreach");
    document.getElementById("outreach")?.scrollIntoView();
  }, []);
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

  const disconnect = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/gmail/disconnect")).json(),
    onSuccess: () => { toast({ title: "Gmail disconnected" }); refresh(); },
    onError: e => toast({ title: "Not disconnected", description: errorText(e), variant: "destructive" }),
  });
  const testSend = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/gmail/test-send", { to: testTo || data?.gmail.testRecipients[0] })).json(),
    onSuccess: () => toast({ title: "Test email sent", description: "Reply to it; the reply shows in the Inbox within 5 minutes." }),
    onError: e => toast({ title: "Test email not sent", description: errorText(e), variant: "destructive" }),
  });
  const checkNow = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/gmail/check-replies")).json() as Promise<{ saved: number; error?: string }>,
    onSuccess: r => {
      toast(r.error ? { title: "Check failed", description: r.error, variant: "destructive" } : { title: r.saved ? `${r.saved} new message(s) in the Inbox` : "No new replies" });
      refresh();
    },
    onError: e => toast({ title: "Check failed", description: errorText(e), variant: "destructive" }),
  });

  if (!data) return null;
  const g = data.gmail;
  const s = data.settings;

  return (
    <Card id="outreach" data-testid="card-outreach-settings">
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
          <Badge variant={g.connected ? "default" : "secondary"}>Gmail: {g.connected ? g.email : "not connected"}</Badge>
          <Badge variant={s.paused ? "destructive" : "secondary"}>{s.paused ? "Paused" : "Not paused"}</Badge>
          <Badge variant="outline">Today: {data.sentToday} sent of {data.todayLimit} allowed</Badge>
        </div>
        {s.paused && s.pausedReason && <p className="text-destructive">{s.pausedReason}</p>}

        <div className="space-y-2 rounded-md border p-3" data-testid="section-gmail">
          <h4 className="font-semibold">Gmail (seann@towngrid.contact)</h4>
          {!g.clientConfigured ? (
            <p className="text-muted-foreground">Waiting for the Railway variables GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET (from the Google Cloud setup).</p>
          ) : !g.connected ? (
            <>
              <p className="text-muted-foreground">Press the button, sign in as seann@towngrid.contact and press Allow. The CRM can then send from that mailbox and read replies to its own emails (nothing else is saved).</p>
              <Button asChild data-testid="button-connect-gmail"><a href="/api/gmail/connect">Connect Gmail</a></Button>
            </>
          ) : (
            <>
              <p>
                Connected as <b>{g.email}</b>{g.connectedAt && <> on {new Date(g.connectedAt).toLocaleDateString()}</>}.
                {" "}Replies checked every 5 minutes{g.lastCheckedAt && <> (last: {new Date(g.lastCheckedAt).toLocaleTimeString()})</>}.
              </p>
              {g.lastError && <p className="text-destructive">Last check: {g.lastError}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Input className="h-8 max-w-xs" type="email" placeholder={g.testRecipients[0] ?? "your address"} value={testTo} onChange={e => setTestTo(e.target.value)} data-testid="input-test-to" />
                <Button size="sm" onClick={() => testSend.mutate()} disabled={testSend.isPending} data-testid="button-test-email">Send a test email</Button>
                <Button size="sm" variant="outline" onClick={() => checkNow.mutate()} disabled={checkNow.isPending} data-testid="button-check-replies">Check for replies now</Button>
                <Button size="sm" variant="ghost" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>Disconnect</Button>
              </div>
              <p className="text-xs text-muted-foreground">Test emails go only to your own addresses ({g.testRecipients.join(", ")}), even while sending is off.</p>
            </>
          )}
        </div>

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
