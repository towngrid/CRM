// Logo Studio build step 3: the rounds on a job page. Each round's concepts, the pick and the
// lock-in check (spec A3), "How it was made" (B4) and the QA result (B5). Build step 4: "Customer view"
// shows the rounds the way the customer will see them (no model names, costs, QA or hidden concepts).
// After round 5: the Final redraw (A3, added Dec 15), shown next to the current pick.
import { Fragment, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Check, CheckCircle2, Copy, Download, Eye, EyeOff, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { LOCK_ITEMS, type LivingBrief } from "@shared/logoQuestionnaire";
import { formatCost } from "@shared/logoStudio";

type QaRecord = {
  pass: boolean; failed: string[]; warnings: string[]; nameSeen: string; problems: string[]; cost: number; notes?: string[];
};
type ConceptFiles = { raw?: string; png?: string; vector?: string; attempts?: { raw: string; png?: string; qa?: QaRecord; notes?: string[] }[] };
export type Concept = {
  id: string; modelName: string; prompt: string; direction: string | null; status: string; error: string | null;
  files: ConceptFiles; qa: QaRecord | null; description: Record<string, string> | null; settings: any;
  picked: boolean; hidden: boolean; cost: number; referenceConceptId: string | null;
};
export type Round = {
  id: string; roundNumber: number; kind: string; status: string; pickedConceptId: string | null; basisConceptId: string | null;
  lockIn: Record<string, { answer: string; whatsOff?: string }> | null; comment: string | null; cost: number;
  promptSet: { notes?: string; cost: number } | null; concepts: Concept[];
};
type Estimate = { typical: number; max: number };

const fileUrl = (key: string, download = false) => `/api/logo-studio/files/${key}${download ? "?download=1" : ""}`;

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const STATUS_TEXT: Record<string, string> = {
  making: "Being made…", ready: "Ready", dropped: "Dropped by QA", failed: "Failed", stopped: "Stopped",
};

export function RoundsPanel(props: {
  jobId: string; stage: string; brief: LivingBrief; rounds: Round[]; lastRound: number;
  hasRound1Prompts: boolean; round1Estimate: Estimate | null; editEstimate: Estimate | null; editModelNames: string[];
  redrawEstimate: Estimate | null; redrawModelNames: string[]; redrawBlocker: string | null;
  onChange: () => void;
}) {
  const { jobId, rounds, lastRound, onChange } = props;
  const { toast } = useToast();
  const [confirm, setConfirm] = useState<null | "round1" | "next" | "redraw">(null);
  const [basis, setBasis] = useState<string>("");
  const [howMade, setHowMade] = useState<Concept | null>(null);
  const [picking, setPicking] = useState<{ round: Round; concept: Concept } | null>(null);
  const [customerView, setCustomerView] = useState(false);

  const post = (url: string, body: unknown = {}) => apiRequest("POST", url, body).then(r => r.json());
  const fail = (title: string) => (e: unknown) => { setConfirm(null); onChange(); toast({ title, description: errorText(e), variant: "destructive" }); };
  const start1 = useMutation({ mutationFn: () => post(`/api/logo-studio/jobs/${jobId}/rounds/1`), onSuccess: () => { setConfirm(null); onChange(); }, onError: fail("Round 1 not started") });
  const startNext = useMutation({ mutationFn: () => post(`/api/logo-studio/jobs/${jobId}/rounds/next`, { basisConceptId: basis || undefined }), onSuccess: () => { setConfirm(null); setBasis(""); onChange(); }, onError: fail("Round not started") });
  const redraw = useMutation({ mutationFn: () => post(`/api/logo-studio/jobs/${jobId}/redraw`), onSuccess: () => { setConfirm(null); onChange(); }, onError: fail("Final redraw not started") });
  const retry = useMutation({ mutationFn: (roundId: string) => post(`/api/logo-studio/jobs/${jobId}/rounds/${roundId}/retry`), onSuccess: onChange, onError: fail("Not started") });
  const approve = useMutation({
    mutationFn: (conceptId: string) => post(`/api/logo-studio/jobs/${jobId}/approve`, { conceptId }),
    onSuccess: () => { onChange(); toast({ title: "Approved: \"Yes, that's it\"", description: "The file pack is built in a later step." }); },
    onError: fail("Not approved"),
  });
  const hide = useMutation({
    mutationFn: (c: Concept) => apiRequest("PATCH", `/api/logo-studio/jobs/${jobId}/concepts/${c.id}`, { hidden: !c.hidden }).then(r => r.json()),
    onSuccess: onChange, onError: fail("Not changed"),
  });

  const running = rounds.some(r => r.status === "running");
  const latest = rounds[rounds.length - 1];
  const picks = rounds.filter(r => r.pickedConceptId).map(r => ({ round: r, concept: r.concepts.find(c => c.id === r.pickedConceptId)! })).filter(p => p.concept);
  const latestPick = picks[picks.length - 1];
  const approved = props.stage === "approved";
  const allLocked = LOCK_ITEMS.every(([k]) => props.brief.locked?.[k]);
  const canNext = !approved && !running && latest && latest.pickedConceptId && latest.roundNumber < lastRound;
  const est = (e: Estimate | null) => e ? <>usually about <b>{formatCost(e.typical)}</b>, at most <b>{formatCost(e.max)}</b> if every concept has to be remade</> : null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <CardTitle className="text-base">Rounds</CardTitle>
          <label className="ml-auto flex items-center gap-2 text-sm font-normal">
            <Switch checked={customerView} onCheckedChange={setCustomerView} />Customer view
          </label>
        </div>
        <CardDescription>
          Round 1: 2 concepts from each model. Rounds 2–{lastRound}: 1 from each model, built on the pick. Claude checks every concept before it's shown
          (name spelled right, locked items kept, readable small, one color, avoid list, brand lookalikes); a concept that fails is made once more, then dropped.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {approved && latestPick && (
          <div className="flex items-center gap-2 rounded-md bg-green-50 p-3 text-sm dark:bg-green-950">
            <CheckCircle2 className="h-4 w-4 text-green-600" />Approved ("Yes, that's it"): the round {latestPick.round.roundNumber} pick from {latestPick.concept.modelName}. The final file pack is a later build step.
          </div>
        )}

        {rounds.length === 0 && (
          !props.hasRound1Prompts ? <p className="text-sm text-muted-foreground">Write the round 1 prompts first (below).</p> :
          confirm !== "round1" ? (
            <Button onClick={() => setConfirm("round1")}><Sparkles className="h-4 w-4 mr-1" />Make round 1…</Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted p-3 text-sm">
              <span>Makes the concepts from the latest round 1 prompts, checks each one, and turns PNGs into SVG. Cost: {est(props.round1Estimate)}; it counts toward today's cap.</span>
              <Button size="sm" onClick={() => start1.mutate()} disabled={start1.isPending}>{start1.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Make round 1"}</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
            </div>
          )
        )}

        {canNext && (
          confirm !== "next" ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => setConfirm("next")}><Sparkles className="h-4 w-4 mr-1" />Make round {latest.roundNumber + 1}…</Button>
              {latestPick && <Button variant="outline" onClick={() => { if (window.confirm("Approve this pick as the final logo (\"Yes, that's it\")? No more rounds after this.")) approve.mutate(latestPick.concept.id); }}>
                <Check className="h-4 w-4 mr-1" />Yes, that's it
              </Button>}
              {allLocked && <span className="text-sm text-green-700">Everything is locked: you can finish now.</span>}
            </div>
          ) : (
            <div className="space-y-3 rounded-md bg-muted p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span>Build on:</span>
                <Select value={basis || latestPick?.concept.id} onValueChange={setBasis}>
                  <SelectTrigger className="w-80"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {picks.slice().reverse().map(p => (
                      <SelectItem key={p.concept.id} value={p.concept.id}>Round {p.round.roundNumber} pick: {p.concept.modelName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-muted-foreground">(pick an earlier one to go back)</span>
              </div>
              <p>Claude writes 1 prompt for each model ({props.editModelNames.join(", ")}) from the brief, the pick and the lock-in answers; then each model builds on the pick. Cost: {est(props.editEstimate)}.</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => startNext.mutate()} disabled={startNext.isPending}>{startNext.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : `Make round ${latest.roundNumber + 1}`}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
              </div>
            </div>
          )
        )}
        {!approved && !running && latest?.pickedConceptId && latest.roundNumber >= lastRound && latestPick && (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => approve.mutate(latestPick.concept.id)}><Check className="h-4 w-4 mr-1" />Yes, that's it</Button>
            {!props.redrawBlocker && (confirm !== "redraw" ? (
              <Button variant="ghost" onClick={() => setConfirm("redraw")}><Sparkles className="h-4 w-4 mr-1" />Not quite sure? See one more fresh design with everything you told us…</Button>
            ) : (
              <div className="flex w-full flex-wrap items-center gap-3 rounded-md bg-muted p-3 text-sm">
                <span>Final redraw: Claude writes one prompt from the whole job (every pick, comment and lock-in answer); {props.redrawModelNames.join(", ")} each draw it fresh.
                  A redraw that loses a locked detail is dropped. One per job. Cost: {est(props.redrawEstimate)}.</span>
                <Button size="sm" onClick={() => redraw.mutate()} disabled={redraw.isPending}>{redraw.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Make the Final redraw"}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
              </div>
            ))}
          </div>
        )}

        {rounds.slice().reverse().map(r => {
          const basisConcept = r.basisConceptId ? rounds.flatMap(x => x.concepts).find(c => c.id === r.basisConceptId) : null;
          const basisRound = basisConcept ? rounds.find(x => x.concepts.some(c => c.id === basisConcept.id)) : null;
          const unfinished = r.concepts.filter(c => c.status === "failed" || c.status === "stopped").length;
          const isRedraw = r.kind === "redraw";
          const currentPick = isRedraw ? basisConcept : null;
          return (
            <div key={r.id} className="space-y-3 rounded-md border p-4">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-medium">{isRedraw ? "Final redraw" : `Round ${r.roundNumber}`}</span>
                {r.status === "running" && <Badge variant="secondary"><Loader2 className="h-3 w-3 mr-1 animate-spin" />{r.concepts.length ? "Making the concepts" : "Claude is writing the prompts"}</Badge>}
                {r.status === "stopped" && <Badge variant="destructive">Stopped</Badge>}
                {basisRound && <span className="text-muted-foreground">{isRedraw ? `drawn fresh from the whole job, next to the round ${basisRound.roundNumber} pick` : `built on the round ${basisRound.roundNumber} pick`}</span>}
                {!customerView && <span className="text-muted-foreground">cost {formatCost(r.cost)}</span>}
                {!customerView && unfinished > 0 && r.status !== "running" && !approved && (
                  <Button size="sm" variant="outline" className="ml-auto" disabled={retry.isPending}
                    onClick={() => { if (window.confirm(`Make the ${unfinished} unfinished concept(s) again? Paid, the same as when they were first made.`)) retry.mutate(r.id); }}>
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />Make the unfinished ones again
                  </Button>
                )}
              </div>
              {!customerView && r.promptSet?.notes && <p className="text-sm rounded bg-amber-50 p-2 dark:bg-amber-950">Claude's note: {r.promptSet.notes}</p>}
              {r.lockIn && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {LOCK_ITEMS.filter(([k]) => r.lockIn?.[k]).map(([k, name]) => (
                    <Badge key={k} variant={r.lockIn![k].answer === "yes" ? "default" : "outline"}>{name}: {r.lockIn![k].answer === "yes" ? "Yes" : `Not yet${r.lockIn![k].whatsOff ? ` (${r.lockIn![k].whatsOff})` : ""}`}</Badge>
                  ))}
                </div>
              )}
              {r.comment && <p className="text-sm">Comment with the pick: "{r.comment}"</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {currentPick?.files.png && (
                  <div className="space-y-2 rounded-md border-2 border-dashed p-2 text-sm">
                    <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-white">
                      <img src={fileUrl(currentPick.files.png)} alt="Your current pick" className="h-full w-full object-contain" loading="lazy" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">Your current pick</span>
                      {!customerView && <Badge variant="secondary">{currentPick.modelName}</Badge>}
                      {!approved && r.status !== "running" && !r.pickedConceptId && (
                        <Button size="sm" className="ml-auto h-7" variant="outline" onClick={() => { if (window.confirm("Keep your current pick as the final logo (\"Yes, that's it\")?")) approve.mutate(currentPick.id); }}>Keep this one</Button>
                      )}
                    </div>
                  </div>
                )}
                {(customerView ? r.concepts.filter(c => c.status === "ready" && !c.hidden) : r.concepts).map((c, i) => (
                  <ConceptCard key={c.id} concept={c} customerLabel={customerView ? `Option ${String.fromCharCode(65 + i)}` : undefined}
                    canPick={!approved && r.status !== "running" && !r.pickedConceptId && latest?.id === r.id && c.status === "ready" && !c.hidden}
                    onPick={() => setPicking({ round: r, concept: c })}
                    onHowMade={() => setHowMade(c)}
                    onHide={!approved && !c.picked && c.status === "ready" ? () => hide.mutate(c) : undefined} />
                ))}
              </div>
            </div>
          );
        })}
      </CardContent>
      {howMade && <HowMadeDialog concept={howMade} onClose={() => setHowMade(null)} />}
      {picking && <PickDialog jobId={jobId} round={picking.round} concept={picking.concept} brief={props.brief}
        onClose={() => setPicking(null)} onDone={(allLocked) => { setPicking(null); onChange(); toast({ title: "Pick saved", description: allLocked ? "Everything is locked now." : undefined }); }} />}
    </Card>
  );
}

function ConceptCard({ concept: c, customerLabel, canPick, onPick, onHowMade, onHide }: {
  concept: Concept; customerLabel?: string; canPick: boolean; onPick: () => void; onHowMade: () => void; onHide?: () => void;
}) {
  const firstTry = c.files.attempts?.[0];
  const shownPng = c.files.png ?? firstTry?.png;
  if (customerLabel) {
    return (
      <div className={`space-y-2 rounded-md border p-2 text-sm ${c.picked ? "ring-2 ring-primary" : ""}`}>
        <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-white">
          {shownPng && <img src={fileUrl(shownPng)} alt={customerLabel} className="h-full w-full object-contain" loading="lazy" />}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium">{customerLabel}</span>
          {c.picked && <Badge>Your pick</Badge>}
          {canPick && <Button size="sm" className="ml-auto h-7" onClick={onPick}>Pick this one</Button>}
        </div>
      </div>
    );
  }
  return (
    <div className={`space-y-2 rounded-md border p-2 text-sm ${c.picked ? "ring-2 ring-primary" : ""} ${c.hidden || c.status === "dropped" ? "opacity-60" : ""}`}>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-white">
        {shownPng ? <img src={fileUrl(shownPng)} alt={c.direction ?? c.modelName} className="h-full w-full object-contain" loading="lazy" />
          : c.status === "making" ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          : <span className="p-4 text-center text-xs text-muted-foreground">{c.error ?? STATUS_TEXT[c.status]}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <Badge variant="secondary">{c.modelName}</Badge>
        {c.picked && <Badge>Picked</Badge>}
        {c.hidden && <Badge variant="outline">Hidden</Badge>}
        {c.status !== "ready" && <Badge variant={c.status === "making" ? "outline" : "destructive"}>{STATUS_TEXT[c.status] ?? c.status}</Badge>}
        {c.status === "ready" && c.qa && (c.qa.pass ? <Badge variant="outline" className="border-green-600 text-green-700">QA passed{c.files.attempts?.length ? " (2nd try)" : ""}</Badge>
          : <Badge variant="outline" className="border-amber-600 text-amber-700">QA didn't run</Badge>)}
        <span className="ml-auto text-xs text-muted-foreground">{formatCost(c.cost)}</span>
      </div>
      {c.direction && <p className="text-xs">{c.direction}</p>}
      {c.status === "making" && c.error && <p className="text-xs text-amber-700">{c.error}</p>}
      {c.status !== "making" && c.status !== "ready" && c.error && shownPng && <p className="text-xs text-destructive">{c.error}</p>}
      {c.qa?.warnings?.length ? <p className="text-xs text-muted-foreground">{c.qa.warnings.join(" ")}</p> : null}
      <div className="flex flex-wrap gap-1">
        {canPick && <Button size="sm" className="h-7" onClick={onPick}>Pick this one</Button>}
        <Button size="sm" variant="outline" className="h-7" onClick={onHowMade}>How it was made</Button>
        {onHide && <Button size="sm" variant="ghost" className="h-7" onClick={onHide} title={c.hidden ? "Show to the customer" : "Hide from the customer"}>
          {c.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </Button>}
      </div>
    </div>
  );
}

function QaBlock({ qa }: { qa: QaRecord }) {
  return (
    <div className="space-y-1 text-sm">
      <p><b>{qa.pass ? "Passed" : qa.failed.length ? "Failed" : "Not checked"}</b>{qa.cost ? ` · ${formatCost(qa.cost)}` : ""}</p>
      {qa.nameSeen && <p>Claude read: "{qa.nameSeen}"</p>}
      {qa.failed.map((f, i) => <p key={i} className="text-destructive">✗ {f}</p>)}
      {qa.warnings.map((w, i) => <p key={i} className="text-amber-700">! {w}</p>)}
      {qa.problems.map((p, i) => <p key={i} className="text-muted-foreground">· {p}</p>)}
    </div>
  );
}

function HowMadeDialog({ concept: c, onClose }: { concept: Concept; onClose: () => void }) {
  const { toast } = useToast();
  const s = c.settings ?? {};
  const first = c.files.attempts?.[0];
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-auto">
        <DialogHeader>
          <DialogTitle>How it was made</DialogTitle>
          <DialogDescription>{c.modelName}{c.direction ? `: ${c.direction}` : ""} · total {formatCost(c.cost)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <section className="space-y-1">
            <h4 className="font-medium">1. The prompt Claude wrote, and the model</h4>
            <div className="flex items-start gap-2">
              <p className="whitespace-pre-wrap rounded bg-muted/50 p-2 flex-1">{c.prompt}</p>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(c.prompt); toast({ title: "Prompt copied" }); }}><Copy className="h-3.5 w-3.5" /></Button>
            </div>
            <p className="text-muted-foreground">Model id {s.modelId ?? "?"} · output {s.output ?? "?"} · settings {JSON.stringify(s.settings ?? {})}{c.referenceConceptId ? " · built on the earlier pick (edit, or style reference for Recraft)" : ""}</p>
          </section>
          <section className="space-y-1">
            <h4 className="font-medium">2. What the model sent back</h4>
            {c.files.raw ? <a className="text-primary underline" href={fileUrl(c.files.raw, true)}><Download className="inline h-3.5 w-3.5 mr-1" />Download the raw file</a> : <p className="text-muted-foreground">Nothing kept.</p>}
            {c.qa?.notes?.length ? c.qa.notes.map((n, i) => <p key={i} className="text-muted-foreground">· {n}</p>) : null}
          </section>
          <section className="space-y-1">
            <h4 className="font-medium">3. The SVG</h4>
            {c.files.vector ? (
              <div className="flex items-center gap-3">
                <img src={fileUrl(c.files.vector)} alt="SVG" className="h-32 w-32 rounded border bg-white object-contain" />
                <a className="text-primary underline" href={fileUrl(c.files.vector, true)}><Download className="inline h-3.5 w-3.5 mr-1" />Download the SVG</a>
              </div>
            ) : <p className="text-muted-foreground">No SVG yet{c.status === "ready" ? " (this model's output is PNG only)" : ""}.</p>}
          </section>
          <section className="space-y-1">
            <h4 className="font-medium">4. Claude's clean-up</h4>
            <p className="text-muted-foreground">Made with the final file pack (build step 6): exact hex colors, the name in a real font, simplified paths, no white background.</p>
          </section>
          <section className="space-y-1">
            <h4 className="font-medium">5. QA check</h4>
            {first?.qa && (
              <div className="flex gap-3 rounded border p-2">
                {first.png && <img src={fileUrl(first.png)} alt="First try" className="h-24 w-24 rounded bg-white object-contain" />}
                <div><p className="font-medium">First try (made again):</p><QaBlock qa={first.qa} /></div>
              </div>
            )}
            {c.qa ? <QaBlock qa={c.qa} /> : <p className="text-muted-foreground">{c.error ?? "Not checked yet."}</p>}
            {c.description && (
              <dl className="grid grid-cols-[6rem_1fr] gap-x-2 gap-y-0.5 pt-1">
                {LOCK_ITEMS.map(([k, name]) => c.description?.[k] ? <Fragment key={k}><dt className="text-muted-foreground">{name}</dt><dd>{c.description[k]}</dd></Fragment> : null)}
              </dl>
            )}
          </section>
          <section className="space-y-1">
            <h4 className="font-medium">6. What the customer saw</h4>
            <p className="text-muted-foreground">{c.hidden ? "Hidden from the customer." : c.status === "ready" ? "This picture. (The watermarked preview arrives with the public page, build step 7.)" : "Not shown: it didn't pass."}</p>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PickDialog({ jobId, round, concept, brief, onClose, onDone }: {
  jobId: string; round: Round; concept: Concept; brief: LivingBrief; onClose: () => void; onDone: (allLocked: boolean) => void;
}) {
  const { toast } = useToast();
  const needsLockIn = round.roundNumber >= 2 && round.kind !== "redraw";
  const open = LOCK_ITEMS.filter(([k]) => !brief.locked?.[k]);
  const [answers, setAnswers] = useState<Record<string, { answer?: "yes" | "not_yet"; whatsOff?: string }>>({});
  const [comment, setComment] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const lockIn = needsLockIn ? Object.fromEntries(open.map(([k]) => [k, { answer: answers[k]?.answer, whatsOff: answers[k]?.whatsOff?.trim() || undefined }])) : undefined;
      return (await apiRequest("POST", `/api/logo-studio/jobs/${jobId}/rounds/${round.id}/pick`, { conceptId: concept.id, lockIn, comment: comment.trim() || null })).json() as Promise<{ allLocked: boolean }>;
    },
    onSuccess: (d) => onDone(d.allLocked),
    onError: (e) => toast({ title: "Pick not saved", description: errorText(e), variant: "destructive" }),
  });
  const ready = !needsLockIn || open.every(([k]) => answers[k]?.answer);
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Pick this one</DialogTitle>
          <DialogDescription>{concept.modelName}{concept.direction ? `: ${concept.direction}` : ""}</DialogDescription>
        </DialogHeader>
        {concept.files.png && <img src={fileUrl(concept.files.png)} alt="" className="mx-auto h-48 w-48 rounded border bg-white object-contain" />}
        {needsLockIn && (
          <div className="space-y-3">
            <p className="text-sm">The lock-in check: anything marked Yes stays exactly the same in later rounds.</p>
            {LOCK_ITEMS.map(([k, name]) => {
              const locked = brief.locked?.[k];
              const a = answers[k];
              return (
                <div key={k} className="space-y-1">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="w-28 font-medium">Is the {name.toLowerCase()} right?</span>
                    {locked ? <Badge>Already locked</Badge> : (
                      <>
                        <Button size="sm" variant={a?.answer === "yes" ? "default" : "outline"} onClick={() => setAnswers(x => ({ ...x, [k]: { ...x[k], answer: "yes" } }))}>Yes</Button>
                        <Button size="sm" variant={a?.answer === "not_yet" ? "default" : "outline"} onClick={() => setAnswers(x => ({ ...x, [k]: { ...x[k], answer: "not_yet" } }))}>Not yet</Button>
                      </>
                    )}
                  </div>
                  {!locked && concept.description?.[k] && <p className="pl-28 text-xs text-muted-foreground">{concept.description[k]}</p>}
                  {a?.answer === "not_yet" && (
                    <Input className="ml-28 w-auto" maxLength={500} placeholder="What's off?" value={a.whatsOff ?? ""}
                      onChange={e => setAnswers(x => ({ ...x, [k]: { ...x[k], whatsOff: e.target.value } }))} />
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="space-y-1">
          <Label>Comment (optional)</Label>
          <Textarea rows={2} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} placeholder="Anything to change in the next round?" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={!ready || save.isPending}>{save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save the pick"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
