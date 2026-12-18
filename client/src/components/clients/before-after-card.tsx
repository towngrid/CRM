// Step 7c-1: the Before-and-after card (client page) and Monthly checks due (Clients list).
// Every button that uses SerpAPI credits asks first and shows the cost.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { compareSnapshots, type SnapshotFacts } from "@shared/clientSnapshots";
import type { ClientSnapshot } from "@shared/schema";

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

type SnapshotInfo = {
  googlePlaceId: string | null; snapshots: ClientSnapshot[]; beforeIsOld: boolean; beforeAgeAtStart: number | null; due: boolean;
  costs: { check: { usual: number; most: number }; find: number };
};
type Candidate = { placeId: string; title: string; address: string; rating: number | null; reviews: number | null };

const day = (d: string | Date) => new Date(d).toLocaleDateString();

export function BeforeAfterCard({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const key = [`/api/clients/${clientId}/snapshots`];
  const { data } = useQuery<SnapshotInfo>({ queryKey: key });
  const [confirm, setConfirm] = useState<"find" | "check" | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const refresh = () => { queryClient.invalidateQueries({ queryKey: key }); queryClient.invalidateQueries({ queryKey: ["/api/client-checks-due"] }); queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}/timeline`] }); };

  const find = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/clients/${clientId}/find-google`)).json() as Promise<{ credits: number; candidates: Candidate[] }>,
    onSuccess: r => { setConfirm(null); setCandidates(r.candidates); toast({ title: `Searched Google (${r.credits} credit${r.credits === 1 ? "" : "s"})`, description: r.candidates.length ? "Pick the right listing." : "No listing found. Check the name and city on the contact." }); },
    onError: e => { setConfirm(null); toast({ title: "Search didn't work", description: errorText(e), variant: "destructive" }); },
  });
  const pick = useMutation({
    mutationFn: async (placeId: string) => (await apiRequest("PUT", `/api/clients/${clientId}/google-listing`, { placeId })).json(),
    onSuccess: () => { setCandidates(null); refresh(); toast({ title: "Google listing linked" }); },
  });
  const check = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/clients/${clientId}/check`)).json() as Promise<{ credits: number }>,
    onSuccess: r => { setConfirm(null); refresh(); toast({ title: `Check done (${r.credits} credit${r.credits === 1 ? "" : "s"})` }); },
    onError: e => { setConfirm(null); toast({ title: "Check didn't work", description: errorText(e), variant: "destructive" }); },
  });

  if (!data) return null;
  const before = data.snapshots.find(s => s.kind === "before");
  const latest = data.snapshots.length > 1 ? data.snapshots[data.snapshots.length - 1] : null;
  const rows = before && latest ? compareSnapshots(before.facts as SnapshotFacts, latest.facts as SnapshotFacts) : [];
  const beforeRows = before ? compareSnapshots(before.facts as SnapshotFacts, before.facts as SnapshotFacts) : [];
  const cost = `about ${data.costs.check.usual} credits, at most ${data.costs.check.most}`;

  return (
    <Card data-testid="card-before-after">
      <CardHeader>
        <CardTitle>Before and after</CardTitle>
        <CardDescription>Only measured facts from the client's public Google profile and website. No promises; checks run only when you click.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!data.googlePlaceId && (
          <div className="space-y-2">
            <p>The Google listing isn't linked yet (this client didn't come from Business Search).</p>
            {confirm === "find"
              ? <div className="flex flex-wrap items-center gap-2"><span>Search Google for this business? Uses {data.costs.find} credit.</span>
                  <Button size="sm" onClick={() => find.mutate()} disabled={find.isPending}>Yes, search</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button></div>
              : <Button size="sm" variant="outline" onClick={() => setConfirm("find")} data-testid="button-find-google">Find on Google</Button>}
            {candidates && (
              <div className="space-y-2">
                {candidates.length > 0 && (
                  <ul className="divide-y rounded-md border">
                    {candidates.map(c => (
                      <li key={c.placeId} className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <span className="flex-1"><b>{c.title}</b> <span className="text-muted-foreground">{c.address}{c.rating ? ` · ${c.rating}★ (${c.reviews ?? 0})` : ""}</span></span>
                        <Button size="sm" variant="outline" onClick={() => pick.mutate(c.placeId)}>This one</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setCandidates(null)} data-testid="button-none-of-these">None of these</Button>
                  <span className="text-xs text-muted-foreground">Nothing is linked until you pick one. If it's missing, check the business name and city on the contact, then search again.</span>
                </div>
              </div>
            )}
          </div>
        )}

        {before ? (
          <p className="text-muted-foreground">
            Before: {day(before.takenAt)} ({before.source === "business_search" ? "from Business Search, free" : `fresh check, ${before.creditsUsed} credits`})
            {latest ? ` · Latest: ${day(latest.takenAt)}` : ""}
            {data.beforeIsOld && ` · The "before" was measured ${data.beforeAgeAtStart} days before they joined; a fresh check would show where they really started.`}
          </p>
        ) : data.googlePlaceId ? <p className="text-muted-foreground">No "before" yet. The first check becomes the before.</p> : null}

        {latest ? (
          rows.length ? (
            <table className="w-full text-left">
              <thead><tr className="text-xs text-muted-foreground"><th className="py-1">What</th><th>Before</th><th>Latest</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.key} className="border-t">
                    <td className="py-1">{r.label}</td><td>{r.before}</td>
                    <td className={r.direction === "better" ? "font-medium text-emerald-700" : r.direction === "worse" ? "text-amber-700" : ""}>{r.latest}{r.direction === "better" ? " ↑" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-muted-foreground">Nothing measured in both checks yet.</p>
        ) : before ? (
          <ul className="grid gap-x-6 md:grid-cols-2">
            {beforeRows.map(r => <li key={r.key} className="flex justify-between border-b py-1"><span className="text-muted-foreground">{r.label}</span><span>{r.before}</span></li>)}
          </ul>
        ) : null}

        {data.googlePlaceId && (
          confirm === "check"
            ? <div className="flex flex-wrap items-center gap-2"><span>Run a fresh check now? Uses {cost}.</span>
                <Button size="sm" onClick={() => check.mutate()} disabled={check.isPending}>{check.isPending ? "Checking…" : "Yes, check"}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button></div>
            : <Button size="sm" variant="outline" onClick={() => setConfirm("check")} data-testid="button-check-now">{before ? "Check now" : "Run the first check"}{data.due && before ? " (due)" : ""}</Button>
        )}
      </CardContent>
    </Card>
  );
}

type Due = { due: { id: string; business: string }[]; estimate: { usual: number; most: number } };

/** Clients list → Monthly checks due. */
export function ChecksDueCard() {
  const { toast } = useToast();
  const { data } = useQuery<Due>({ queryKey: ["/api/client-checks-due"] });
  const [confirming, setConfirming] = useState(false);
  const run = useMutation({
    mutationFn: async (ids: string[]) => (await apiRequest("POST", "/api/client-checks", { clientIds: ids })).json() as Promise<{ credits: number; results: { ok: boolean; message?: string }[] }>,
    onSuccess: r => {
      setConfirming(false);
      const failed = r.results.filter(x => !x.ok);
      toast({ title: `Checks done: ${r.results.length - failed.length} of ${r.results.length} (${r.credits} credits)`, description: failed[0]?.message, variant: failed.length ? "destructive" : undefined });
      queryClient.invalidateQueries({ queryKey: ["/api/client-checks-due"] });
    },
    onError: e => { setConfirming(false); toast({ title: "Checks didn't run", description: errorText(e), variant: "destructive" }); },
  });
  if (!data || data.due.length === 0) return null;
  const batch = data.due.slice(0, 10);
  return (
    <Card data-testid="card-checks-due">
      <CardContent className="flex flex-wrap items-center gap-3 py-4 text-sm">
        <span className="flex-1"><b>Monthly checks due:</b> {data.due.map(d => d.business).join(", ")}</span>
        {confirming
          ? <><span>Check {batch.length} client{batch.length === 1 ? "" : "s"}: about {batch.length * 3} credits (at most {batch.length * 4}).</span>
              <Button size="sm" onClick={() => run.mutate(batch.map(d => d.id))} disabled={run.isPending}>{run.isPending ? "Checking…" : "Yes, run"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button></>
          : <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>Run checks</Button>}
      </CardContent>
    </Card>
  );
}
