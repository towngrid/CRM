// Client page → Accounts (Step 7b): every online account, who owns it, TownGrid's access, and where
// the password is kept. Never the password itself. Plus the leaving checklist and owner summary.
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
import { Trash2 } from "lucide-react";
import {
  ACCESS_LABELS, ACCOUNT_PLATFORMS, OWNER_LABELS, PASSWORD_LOCATION_HINT, leavingStatus, leavingSummary, stillHasAccess,
  type AccountOwner, type TownGridAccess,
} from "@shared/clientAccounts";
import type { ClientAccount } from "@shared/schema";

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

export function AccountsCard({ clientId, business, ownerFirstName, leaving }: { clientId: string; business: string; ownerFirstName?: string | null; leaving: boolean }) {
  const { toast } = useToast();
  const key = [`/api/clients/${clientId}/accounts`];
  const { data: accounts = [] } = useQuery<ClientAccount[]>({ queryKey: key });
  const [newPlatform, setNewPlatform] = useState<string>(ACCOUNT_PLATFORMS[0]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showLeaving, setShowLeaving] = useState(false);
  const refresh = () => { queryClient.invalidateQueries({ queryKey: key }); queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}/timeline`] }); };

  const add = useMutation({
    mutationFn: async (body: Record<string, unknown>) => (await apiRequest("POST", `/api/clients/${clientId}/accounts`, body)).json(),
    onSuccess: refresh,
    onError: e => toast({ title: "Not added", description: errorText(e), variant: "destructive" }),
  });
  const update = useMutation({
    mutationFn: async (v: { id: string; patch: Record<string, unknown> }) => (await apiRequest("PATCH", `/api/clients/${clientId}/accounts/${v.id}`, v.patch)).json(),
    onSuccess: refresh,
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/clients/${clientId}/accounts/${id}`)).json(),
    onSuccess: refresh,
  });

  const status = leavingStatus(accounts);
  const summary = leavingSummary(business, accounts, ownerFirstName);

  return (
    <Card data-testid="card-accounts">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Every online account, who owns it (always the business) and TownGrid's access. <b>Never type a password here</b>: only where it's kept.</CardDescription>
        </div>
        <Button size="sm" variant={leaving || showLeaving ? "default" : "outline"} onClick={() => setShowLeaving(!showLeaving)} data-testid="button-leaving">Leaving checklist</Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {accounts.length === 0 && <p className="text-muted-foreground">No accounts listed yet.</p>}
        <ul className="divide-y rounded-md border">
          {accounts.map(a => (
            <li key={a.id} className="px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-medium">{a.platform}{a.accountName ? <span className="font-normal text-muted-foreground"> · {a.accountName}</span> : null}</span>
                <Badge variant="outline" className={a.owner === "business" ? "" : "text-amber-700"}>{OWNER_LABELS[a.owner as AccountOwner] ?? a.owner}</Badge>
                <Badge variant="secondary">TownGrid: {a.accessRemovedAt ? "removed" : ACCESS_LABELS[a.towngridAccess as TownGridAccess] ?? a.towngridAccess}</Badge>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpenId(openId === a.id ? null : a.id)}>{openId === a.id ? "Close" : "Details"}</Button>
              </div>
              {openId === a.id && <AccountForm account={a} onSave={patch => { update.mutate({ id: a.id, patch }); setOpenId(null); }} onDelete={() => { remove.mutate(a.id); setOpenId(null); }} />}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={newPlatform} onValueChange={setNewPlatform}>
            <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
            <SelectContent>{ACCOUNT_PLATFORMS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={() => add.mutate({ platform: newPlatform })} disabled={add.isPending}>Add account</Button>
          <Button size="sm" variant="ghost" onClick={() => add.mutate({ usual: true })} disabled={add.isPending} data-testid="button-add-usual-accounts">Add the usual accounts</Button>
        </div>

        {(leaving || showLeaving) && (
          <div className="space-y-3 rounded-md border border-amber-300 p-3" data-testid="leaving-checklist">
            <h4 className="font-semibold">Leaving checklist</h4>
            <p className="text-muted-foreground">Remove TownGrid's access everywhere and make sure every account is in the business's name, then send the owner the summary.</p>
            <ul className="space-y-1">
              {accounts.map(a => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="flex-1">{a.platform}{a.accountName ? ` · ${a.accountName}` : ""}</span>
                  {a.owner !== "business" && <Badge variant="outline" className="text-amber-700">Put in the business's name</Badge>}
                  {stillHasAccess(a)
                    ? <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => update.mutate({ id: a.id, patch: { accessRemoved: true } })}>TownGrid access removed</Button>
                    : <span className="text-xs text-muted-foreground">{a.accessRemovedAt ? `Access removed ${new Date(a.accessRemovedAt).toLocaleDateString()}` : "No TownGrid access"}</span>}
                </li>
              ))}
            </ul>
            <p className={status.done ? "text-emerald-700" : "text-amber-700"}>
              {status.done ? "All done: everything is in the business's name and TownGrid has no access." : `${status.accessLeft} account(s) still have TownGrid access; ${status.notOwned} not confirmed in the business's name.`}
            </p>
            <div className="space-y-1">
              <p className="font-medium">Summary for the owner</p>
              <Textarea readOnly rows={Math.min(14, 8 + accounts.length)} value={summary} className="text-xs" />
              <Button size="sm" variant="outline" disabled={!status.done} onClick={async () => { try { await navigator.clipboard.writeText(summary); toast({ title: "Summary copied" }); } catch { toast({ title: "Copy it from the box above" }); } }}>
                Copy summary{status.done ? "" : " (finish the checklist first)"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AccountForm({ account, onSave, onDelete }: { account: ClientAccount; onSave: (patch: Record<string, unknown>) => void; onDelete: () => void }) {
  const [v, setV] = useState({
    accountName: account.accountName ?? "", login: account.login ?? "", owner: account.owner, towngridAccess: account.towngridAccess,
    accessSince: account.accessSince ? new Date(account.accessSince).toISOString().slice(0, 10) : "",
    twoStep: account.twoStep ?? "", passwordLocation: account.passwordLocation ?? "", notes: account.notes ?? "",
  });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  return (
    <div className="mt-2 grid gap-2 md:grid-cols-2">
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Account name</span><Input className="h-8" placeholder="e.g. Joe's Pizza Glen Cove" value={v.accountName} onChange={e => set({ accountName: e.target.value })} /></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Login username or email</span><Input className="h-8" value={v.login} onChange={e => set({ login: e.target.value })} /></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Owner</span>
        <Select value={v.owner} onValueChange={o => set({ owner: o })}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(OWNER_LABELS) as AccountOwner[]).map(o => <SelectItem key={o} value={o}>{OWNER_LABELS[o]}</SelectItem>)}</SelectContent></Select></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">TownGrid's access</span>
        <Select value={v.towngridAccess} onValueChange={o => set({ towngridAccess: o })}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(ACCESS_LABELS) as TownGridAccess[]).map(o => <SelectItem key={o} value={o}>{ACCESS_LABELS[o]}</SelectItem>)}</SelectContent></Select></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">TownGrid's access since</span><Input className="h-8" type="date" value={v.accessSince} onChange={e => set({ accessSince: e.target.value })} /></label>
      <label className="space-y-1"><span className="text-xs text-muted-foreground">Where the 2-step codes go</span><Input className="h-8" placeholder="e.g. owner's cell" value={v.twoStep} onChange={e => set({ twoStep: e.target.value })} /></label>
      <label className="space-y-1 md:col-span-2"><span className="text-xs text-muted-foreground">{PASSWORD_LOCATION_HINT}</span><Input className="h-8" value={v.passwordLocation} onChange={e => set({ passwordLocation: e.target.value })} /></label>
      <label className="space-y-1 md:col-span-2"><span className="text-xs text-muted-foreground">Notes (no passwords or codes)</span><Textarea rows={2} value={v.notes} onChange={e => set({ notes: e.target.value })} /></label>
      <div className="flex gap-2 md:col-span-2">
        <Button size="sm" onClick={() => onSave({ ...v, accessSince: v.accessSince || null })}>Save</Button>
        <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}><Trash2 className="mr-1 h-4 w-4" />Remove</Button>
      </div>
    </div>
  );
}
