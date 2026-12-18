// Step 7a: Clients. The list (/clients) and one client's page with its 30-day checklist (/clients/:id).
import { useState } from "react";
import { Link, useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowLeft, CheckCircle2, Circle, Clock, MinusCircle, Plus, UserRound, Building2 } from "lucide-react";
import { CHECKLIST_STATUS_LABELS, CLIENT_STATUS_LABELS, WEBSITE_MODE_LABELS, clientNumberLabel, parseClientNumber, type ChecklistStatus, type ClientStatus, type WebsiteMode } from "@shared/clients";
import type { ClientChecklistRow } from "@shared/schema";
import type { TechProfile } from "@shared/techProfile";
import { AccessWarning, ClientNeedsCard, TechProfileCard } from "@/components/clients/tech-profile-card";
import { AccountsCard } from "@/components/clients/accounts-card";
import { OwnerCoachCard } from "@/components/clients/owner-coach-card";
import { TimelineCard } from "@/components/clients/timeline-card";
import { PhotosCard } from "@/components/clients/photos-card";
import { BeforeAfterCard, ChecksDueCard } from "@/components/clients/before-after-card";

type ClientRow = {
  id: string; clientNumber: number; business: string; city: string | null; industryType: string | null; plan: string | null;
  status: ClientStatus; day: number; progress: { done: number; total: number; percent: number };
  waitingOnOwner: number; nextTowngrid: string | null; nextOwner: string | null; lastContactAt: string | null; startedAt: string;
  accessFlags: number; techDone: boolean;
};

type ClientDetail = {
  client: { id: string; clientNumber: number; status: ClientStatus; startedAt: string; dealId: string | null; websiteMode: WebsiteMode; techProfile: TechProfile | null };
  contact: { id: string; company: string | null; firstName: string | null; lastName: string | null; city: string | null; email: string | null; phone: string | null };
  deal: { id: string; plan: string | null } | null;
  items: (ClientChecklistRow & { previousPath: boolean })[];
  day: number; progress: { done: number; total: number; percent: number };
  nextTowngridId: string | null; nextOwnerId: string | null;
};

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const STATUS_ICON: Record<ChecklistStatus, JSX.Element> = {
  todo: <Circle className="h-4 w-4 text-muted-foreground" />,
  waiting_owner: <Clock className="h-4 w-4 text-amber-500" />,
  done: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
  skipped: <MinusCircle className="h-4 w-4 text-muted-foreground" />,
};

function WhoBadge({ who }: { who: string }) {
  if (who === "both") return <Badge variant="outline" className="gap-1 text-xs"><UserRound className="h-3 w-3" />Owner + TownGrid</Badge>;
  return who === "owner"
    ? <Badge variant="outline" className="gap-1 text-xs"><UserRound className="h-3 w-3" />Owner</Badge>
    : <Badge variant="secondary" className="gap-1 text-xs"><Building2 className="h-3 w-3" />TownGrid</Badge>;
}

export default function ClientsPage() {
  const [, params] = useRoute("/clients/:id");
  return (
    <main className="flex-1 min-h-0 overflow-y-auto p-6 bg-muted/30" data-testid="clients-page">
      {params?.id ? <ClientPage id={params.id} /> : <ClientList />}
    </main>
  );
}

/** "Last contact: 3 days ago" (7f); amber after 14 days or when nobody has talked to an active client yet. */
function LastContact({ at, active }: { at: string | null; active: boolean }) {
  const days = at ? Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000) : null;
  const stale = active && (days == null || days >= 14);
  const text = days == null ? "no contact logged yet" : days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  return <p className={`mt-1 text-xs ${stale ? "text-amber-700" : "text-muted-foreground"}`} data-testid="text-last-contact">Last contact: {text}</p>;
}

function ClientList() {
  const { data: allRows = [], isLoading } = useQuery<ClientRow[]>({ queryKey: ["/api/clients"] });
  const { data: videoWarnings = {} } = useQuery<Record<string, { held: number; headsUp: number }>>({ queryKey: ["/api/client-photo-warnings"] });
  const [q, setQ] = useState("");
  const wanted = parseClientNumber(q);
  const rows = q.trim()
    ? allRows.filter(r => (wanted != null && r.clientNumber === wanted) || r.business.toLowerCase().includes(q.trim().toLowerCase()))
    : allRows;
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-3xl font-bold">Clients</h1>
        <p className="text-muted-foreground">Every business you've won, and how far along its first 30 days are. A deal moved to Won appears here automatically.</p>
      </div>
      <ChecksDueCard />
      {allRows.length > 0 && (
        <Input className="h-9 max-w-xs" placeholder="Find a client: TG-0001 or a name" value={q} onChange={e => setQ(e.target.value)} data-testid="input-find-client" />
      )}
      {isLoading ? <p className="text-muted-foreground">Loading…</p> : rows.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">
          {allRows.length === 0
            ? <>No clients yet. When you move a deal to <b>Won</b> in Pipeline, the business shows up here with its 30-day checklist.</>
            : <>No client matches "{q.trim()}".</>}
        </CardContent></Card>
      ) : (
        <div className="grid gap-3">
          {rows.map(r => (
            <Link key={r.id} href={`/clients/${r.id}`}>
              <Card className="cursor-pointer transition hover:shadow-md" data-testid={`client-row-${r.id}`}>
                <CardContent className="flex flex-col gap-3 py-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-xs">{clientNumberLabel(r.clientNumber)}</Badge>
                      <span className="font-semibold">{r.business}</span>
                      {r.status !== "active" && <Badge variant="outline">{CLIENT_STATUS_LABELS[r.status]}</Badge>}
                      {r.waitingOnOwner > 0 && <Badge variant="outline" className="text-amber-700">{r.waitingOnOwner} waiting on owner</Badge>}
                      {r.accessFlags > 0 && <Badge variant="outline" className="text-amber-700">Access to sort out</Badge>}
                      {videoWarnings[r.id]?.held > 0 && <Badge variant="outline" className="text-amber-700">{videoWarnings[r.id].held} unused video{videoWarnings[r.id].held === 1 ? "" : "s"} at 90 days</Badge>}
                      {!r.techDone && <Badge variant="outline" className="text-muted-foreground">Tech questionnaire not filled in</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[r.industryType, r.city, r.plan].filter(Boolean).join(" · ")}{r.status === "active" && ` · Day ${r.day}`}
                    </p>
                    {(r.nextTowngrid || r.nextOwner) && (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        Next: {r.nextTowngrid ?? "nothing for TownGrid"}{r.nextOwner && ` · Owner: ${r.nextOwner}`}
                      </p>
                    )}
                  </div>
                  <div className="w-full md:w-56">
                    <div className="mb-1 flex justify-between text-xs"><span>{r.progress.done} of {r.progress.total} done</span><span>{r.progress.percent}%</span></div>
                    <Progress value={r.progress.percent} />
                    <LastContact at={r.lastContactAt} active={r.status === "active"} />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      {rows.length > 0 && <ClientNeedsCard />}
    </div>
  );
}

function ClientPage({ id }: { id: string }) {
  const { toast } = useToast();
  const { data, isLoading } = useQuery<ClientDetail>({ queryKey: [`/api/clients/${id}`] });
  const { data: photoCounts } = useQuery<{ counts: { text: string } }>({ queryKey: [`/api/clients/${id}/photos`] });
  const [newItem, setNewItem] = useState("");
  const [newWho, setNewWho] = useState<"towngrid" | "owner" | "both">("towngrid");
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${id}`] });
    queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${id}/coach`] });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${id}/timeline`] });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${id}/photos`] });
  };
  const updateItem = useMutation({
    mutationFn: async (v: { itemId: string; patch: Record<string, unknown> }) =>
      (await apiRequest("PATCH", `/api/clients/${id}/items/${v.itemId}`, v.patch)).json(),
    onSuccess: refresh,
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const setStatus = useMutation({
    mutationFn: async (patch: { status?: ClientStatus; websiteMode?: WebsiteMode }) => (await apiRequest("PATCH", `/api/clients/${id}`, patch)).json(),
    onSuccess: refresh,
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const addItem = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/clients/${id}/items`, { title: newItem.trim(), who: newWho })).json(),
    onSuccess: () => { setNewItem(""); refresh(); },
    onError: e => toast({ title: "Not added", description: errorText(e), variant: "destructive" }),
  });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!data) return <p>Client not found. <Link href="/clients" className="underline">Back to Clients</Link></p>;
  const { contact, client, items, progress } = data;
  const business = contact.company || [contact.firstName, contact.lastName].filter(Boolean).join(" ") || "(no name)";
  const sections = Array.from(new Set(items.map(i => i.section)));
  const nextTowngrid = items.find(i => i.id === data.nextTowngridId);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/clients" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"><ArrowLeft className="h-4 w-4" />Clients</Link>
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">{business} <span className="align-middle font-mono text-lg font-normal text-muted-foreground" data-testid="text-client-number">{clientNumberLabel(client.clientNumber)}</span></h1>
          <p className="text-muted-foreground">
            {[contact.city, data.deal?.plan].filter(Boolean).join(" · ")}
            {" · "}Client since {new Date(client.startedAt).toLocaleDateString()}{client.status === "active" && ` (day ${data.day})`}
          </p>
          <div className="mt-1 flex flex-wrap gap-3 text-sm">
            {client.dealId && <Link href={`/deal/${client.dealId}`} className="underline">Open the deal</Link>}
            {contact.email && <span className="text-muted-foreground">{contact.email}</span>}
            {contact.phone && <span className="text-muted-foreground">{contact.phone}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Website</span>
          <Select value={client.websiteMode} onValueChange={v => setStatus.mutate({ websiteMode: v as WebsiteMode })}>
            <SelectTrigger className="h-8 w-40" data-testid="select-website-mode"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(WEBSITE_MODE_LABELS) as WebsiteMode[]).map(m => <SelectItem key={m} value={m}>{WEBSITE_MODE_LABELS[m]}</SelectItem>)}
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">Status</span>
          <Select value={client.status} onValueChange={v => setStatus.mutate({ status: v as ClientStatus })}>
            <SelectTrigger className="h-8 w-32" data-testid="select-client-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]).map(s => <SelectItem key={s} value={s}>{CLIENT_STATUS_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Card><CardContent className="py-4">
          <div className="mb-1 flex justify-between text-sm"><span className="font-medium">First 30 days</span><span>{progress.done} of {progress.total}</span></div>
          <Progress value={progress.percent} />
          <p className="mt-1 text-xs text-muted-foreground">{progress.percent}% done (skipped items don't count)</p>
        </CardContent></Card>
        <Card><CardContent className="py-4">
          <p className="text-xs font-medium text-muted-foreground">Next for TownGrid</p>
          <p className="text-sm">{nextTowngrid?.title ?? "Nothing open"}</p>
        </CardContent></Card>
      </div>

      <OwnerCoachCard clientId={client.id} />

      <BeforeAfterCard clientId={client.id} />

      <AccessWarning profile={client.techProfile} />

      <Card>
        <CardHeader>
          <CardTitle>30-day checklist</CardTitle>
          <CardDescription>Tick items off as they're done. Add a note or a proof link (a screenshot or page) so the monthly report can show the work. The website items follow the Website switch above (TownGrid site or Keep their site).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {sections.map(section => (
            <div key={section} className="space-y-2">
              <h4 className="text-sm font-semibold">{section}</h4>
              <ul className="divide-y rounded-md border">
                {items.filter(i => i.section === section).map(item => (
                  <ChecklistRow key={item.id} item={item} onChange={patch => updateItem.mutate({ itemId: item.id, patch })}
                    extra={item.title.startsWith("Photos collected") ? photoCounts?.counts.text : undefined} />
                ))}
              </ul>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Input className="h-8 max-w-md" placeholder="Add an item just for this client" value={newItem} onChange={e => setNewItem(e.target.value)} />
            <Select value={newWho} onValueChange={v => setNewWho(v as "towngrid" | "owner" | "both")}>
              <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="towngrid">TownGrid</SelectItem><SelectItem value="owner">Owner</SelectItem><SelectItem value="both">Owner + TownGrid</SelectItem></SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={() => addItem.mutate()} disabled={!newItem.trim() || addItem.isPending}><Plus className="mr-1 h-4 w-4" />Add</Button>
          </div>
        </CardContent>
      </Card>

      <PhotosCard clientId={client.id} />

      <TimelineCard clientId={client.id} />

      <AccountsCard clientId={client.id} business={business} ownerFirstName={contact.firstName} leaving={client.status === "ended"} />

      <TechProfileCard key={client.techProfile?.updatedAt ?? "none"} clientId={client.id} profile={client.techProfile} />
    </div>
  );
}

function ChecklistRow({ item, onChange, extra }: { item: ClientChecklistRow & { previousPath: boolean }; onChange: (patch: Record<string, unknown>) => void; extra?: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.proofNote ?? "");
  const [url, setUrl] = useState(item.proofUrl ?? "");
  const status = item.status as ChecklistStatus;
  return (
    <li className="px-3 py-2" data-testid={`checklist-item-${item.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Mark done" onClick={() => onChange({ status: status === "done" ? "todo" : "done" })}>{STATUS_ICON[status]}</button>
        <span className={`min-w-0 flex-1 text-sm ${status === "done" ? "text-muted-foreground line-through" : ""} ${status === "skipped" || item.previousPath ? "text-muted-foreground" : ""}`}>
          {item.title}{item.previousPath && <span className="ml-1 text-xs italic">(previous website path, not counted)</span>}
        </span>
        <WhoBadge who={item.who} />
        <Select value={status} onValueChange={v => onChange({ status: v })}>
          <SelectTrigger className="h-7 w-40 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(CHECKLIST_STATUS_LABELS) as ChecklistStatus[]).map(s => <SelectItem key={s} value={s}>{CHECKLIST_STATUS_LABELS[s]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen(!open)}>{open ? "Close" : item.proofNote || item.proofUrl ? "Note ✓" : "Note"}</Button>
      </div>
      {item.who !== "towngrid" && item.ownerStep && <p className="ml-6 text-xs text-muted-foreground">{item.ownerStep}</p>}
      {extra && <p className="ml-6 text-xs font-medium text-muted-foreground" data-testid="text-checklist-photo-counts">{extra} (see Photos and videos below)</p>}
      {item.doneAt && <p className="ml-6 text-xs text-muted-foreground">Done {new Date(item.doneAt).toLocaleDateString()}</p>}
      {open && (
        <div className="ml-6 mt-2 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
          <Input className="h-8" placeholder="Note" value={note} onChange={e => setNote(e.target.value)} />
          <Input className="h-8" placeholder="Proof link (https://…)" value={url} onChange={e => setUrl(e.target.value)} />
          <Button size="sm" onClick={() => { onChange({ proofNote: note.trim() || null, proofUrl: url.trim() || null }); setOpen(false); }}>Save</Button>
        </div>
      )}
    </li>
  );
}
