// Logo Studio: start a logo job from the questionnaire, see its living brief, have Claude write the
// round 1 prompts (build step 2), and make the rounds (build step 3, RoundsPanel).
import { Fragment, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import Header from "@/components/layout/header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowLeft, Copy, Loader2, Sparkles, Trash2 } from "lucide-react";
import { EMPTY_QUESTIONNAIRE, QuestionnaireForm, type QuestionnaireDraft } from "@/components/logo-studio/questionnaire-form";
import { LOCK_ITEMS, briefAsText, type LivingBrief } from "@shared/logoQuestionnaire";
import { formatCost } from "@shared/logoStudio";
import { RoundsPanel, type Round } from "@/components/logo-studio/rounds-panel";
import { BakeoffCard, type Bakeoff } from "@/components/logo-studio/bakeoff-card";

type PromptSet = {
  round: number; at: string; claudeModel: string; cost: number; seconds: number; notes: string;
  prompts: { modelId: string; modelName: string; direction: string; prompt: string }[];
};
type JobData = {
  job: {
    id: string; businessName: string; source: string; stage: string; isTest: boolean; aiCost: number; createdAt: string;
    questionnaire: QuestionnaireDraft; livingBrief: LivingBrief;
  };
  promptSets: PromptSet[];
  events: { at: string; kind: string }[];
  round1Models: { id: string; name: string }[];
  editModels: { id: string; name: string }[];
  promptEstimate: number;
  round1Estimate: { typical: number; max: number } | null;
  editEstimate: { typical: number; max: number } | null;
  redrawModels: { id: string; name: string }[];
  redrawEstimate: { typical: number; max: number } | null;
  redrawBlocker: string | null;
  lastRound: number;
  rounds: Round[];
  bakeoff: Bakeoff;
  canEditAnswers: boolean;
};

export const SOURCE_LABELS: Record<string, string> = {
  internal: "Internal", client: "Client", prospect_demo: "Prospect demo", logo_maker: "Logo Maker",
};
const EVENT_LABELS: Record<string, string> = {
  created: "Job started", answers_changed: "Answers changed", notes_changed: "Seann's notes changed", prompts_written: "Claude wrote prompts",
  round_started: "Round started", round_done: "Round finished", round_stopped: "Round stopped", round_retry: "Unfinished concepts made again",
  picked: "Favorite picked", redraw_started: "Final redraw started", bakeoff_scored: "Bake-off: score saved", approved: "Approved: \"Yes, that's it\"", concept_hidden: "Concept hidden", concept_shown: "Concept shown again",
};

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

export default function LogoJobPage() {
  const [isNew] = useRoute("/logo-studio/jobs/new");
  const [, params] = useRoute("/logo-studio/jobs/:id");
  return (
    <div className="flex-1 overflow-auto">
      <Header title="Logo Studio" showAddButton={false} />
      <div className="p-6 space-y-6 max-w-5xl">
        <Link href="/logo-studio"><Button variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 mr-1" />All logo jobs</Button></Link>
        {isNew ? <NewJob /> : params?.id ? <JobView id={params.id} /> : null}
      </div>
    </div>
  );
}

function NewJob() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [source, setSource] = useState("internal");
  const [isTest, setIsTest] = useState(true);
  const create = useMutation({
    mutationFn: async (q: QuestionnaireDraft) => (await apiRequest("POST", "/api/logo-studio/jobs", { questionnaire: q, source, isTest })).json() as Promise<{ id: string }>,
    onSuccess: (d) => { queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/jobs"] }); navigate(`/logo-studio/jobs/${d.id}`); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  return (
    <>
      <div>
        <h2 className="text-xl font-semibold">New logo job</h2>
        <p className="text-sm text-muted-foreground">The same questions the public Logo Maker will ask. Saving costs nothing; Claude only writes prompts when you click that button on the next screen.</p>
      </div>
      <QuestionnaireForm initial={EMPTY_QUESTIONNAIRE} submitLabel="Save and see the brief" busy={create.isPending} onSubmit={q => create.mutate(q)}
        extra={
          <Card><CardContent className="pt-6 flex flex-wrap items-center gap-6 text-sm">
            <div className="flex items-center gap-2">
              <Label>Job for</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>{["internal", "client", "prospect_demo"].map(s => <SelectItem key={s} value={s}>{SOURCE_LABELS[s]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2"><Checkbox checked={isTest} onCheckedChange={v => setIsTest(!!v)} />Test job (left out of the numbers; can be deleted)</label>
          </CardContent></Card>
        } />
    </>
  );
}

function JobView({ id }: { id: string }) {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const key = [`/api/logo-studio/jobs/${id}`];
  const data = useQuery<JobData>({
    queryKey: key,
    refetchInterval: (q) => ((q.state.data as JobData | undefined)?.rounds?.some(r => r.status === "running") ? 3000 : false),
  });
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/jobs"] });
    queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/settings"] });
    queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/spend"] });
  };
  const saveAnswers = useMutation({
    mutationFn: async (q: QuestionnaireDraft) => (await apiRequest("PUT", `/api/logo-studio/jobs/${id}/questionnaire`, { questionnaire: q })).json(),
    onSuccess: () => { setEditing(false); refresh(); toast({ title: "Answers saved; the brief is updated" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const saveNotes = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `/api/logo-studio/jobs/${id}/notes`, { seannNotes: notes ?? "" })).json(),
    onSuccess: () => { setNotes(null); refresh(); toast({ title: "Notes saved" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const write = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/logo-studio/jobs/${id}/write-prompts`, {})).json() as Promise<PromptSet>,
    onSuccess: (s) => { setConfirming(false); refresh(); toast({ title: `Claude wrote ${s.prompts.length} prompts`, description: `Cost ${formatCost(s.cost)}` }); },
    onError: (e) => { setConfirming(false); refresh(); toast({ title: "Prompts not written", description: errorText(e), variant: "destructive" }); },
  });
  const remove = useMutation({
    mutationFn: async () => (await apiRequest("DELETE", `/api/logo-studio/jobs/${id}`)).json(),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/jobs"] }); navigate("/logo-studio"); },
    onError: (e) => toast({ title: "Not deleted", description: errorText(e), variant: "destructive" }),
  });

  if (data.isLoading) return <p>Loading…</p>;
  if (!data.data) return <p className="text-destructive">{errorText(data.error)}</p>;
  const { job, events, round1Models, promptEstimate, canEditAnswers, rounds } = data.data;
  const promptSets = data.data.promptSets.filter(s => s.round === 1);
  const brief = job.livingBrief;

  if (editing) {
    return (
      <>
        <h2 className="text-xl font-semibold">Change the answers: {job.businessName}</h2>
        <QuestionnaireForm initial={job.questionnaire} submitLabel="Save answers" busy={saveAnswers.isPending} onSubmit={q => saveAnswers.mutate(q)}
          extra={<Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>} />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">{job.businessName}</h2>
        <Badge variant="secondary">{SOURCE_LABELS[job.source] ?? job.source}</Badge>
        {job.isTest && <Badge variant="outline">Test</Badge>}
        <span className="text-sm text-muted-foreground">AI cost so far {formatCost(job.aiCost)}</span>
        <div className="ml-auto flex gap-2">
          {canEditAnswers && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Change the answers</Button>}
          <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(`${job.businessName}\n\n${briefAsText(brief)}`); toast({ title: "Brief copied" }); }}>
            <Copy className="h-4 w-4 mr-1" />Copy brief for Claude
          </Button>
          {job.isTest && <Button size="sm" variant="ghost" onClick={() => { if (confirm("Delete this test job and everything in it?")) remove.mutate(); }}><Trash2 className="h-4 w-4" /></Button>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Living brief</CardTitle>
            <CardDescription>Built from the answers. From round 2 on it also keeps what the customer locked in and every pick and comment.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1.5">
              {brief.facts.map((f, i) => (<Fragment key={i}><dt className="text-muted-foreground">{f.topic}</dt><dd>{f.text}</dd></Fragment>))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {LOCK_ITEMS.map(([k, name]) => (
                <Badge key={k} variant={brief.locked[k] ? "default" : "outline"}>{name} {brief.locked[k] ? "✓ locked" : "open"}</Badge>
              ))}
            </div>
            <div className="space-y-2">
              <Label>Seann's notes (read by Claude when it writes prompts)</Label>
              <Textarea rows={3} maxLength={2000} value={notes ?? brief.seannNotes ?? ""} onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Owner said on the phone she wants it to feel like her grandmother's bakery." />
              {notes !== null && <Button size="sm" onClick={() => saveNotes.mutate()} disabled={saveNotes.isPending}>Save notes</Button>}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-3"><CardTitle className="text-base">Timeline</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {events.map((e, i) => (
              <div key={i} className="flex justify-between gap-3">
                <span>{EVENT_LABELS[e.kind] ?? e.kind}</span>
                <span className="text-muted-foreground">{new Date(e.at).toLocaleString()}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <RoundsPanel jobId={job.id} stage={job.stage} brief={brief} rounds={rounds} lastRound={data.data.lastRound}
        hasRound1Prompts={promptSets.length > 0} round1Estimate={data.data.round1Estimate} editEstimate={data.data.editEstimate}
        editModelNames={data.data.editModels.map(m => m.name)} redrawEstimate={data.data.redrawEstimate}
        redrawModelNames={data.data.redrawModels.map(m => m.name)} redrawBlocker={data.data.redrawBlocker} onChange={refresh} />

      <BakeoffCard jobId={job.id} bakeoff={data.data.bakeoff} rounds={rounds} onChange={refresh} />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Round 1 prompts</CardTitle>
          <CardDescription>
            Claude turns the brief into {round1Models.length * 2} prompts, 2 for each model on for Round 1 ({round1Models.map(m => m.name).join(", ") || "none"}).
            Round 1 uses the latest set.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {rounds.length > 0 ? null : !confirming ? (
            <Button onClick={() => setConfirming(true)} disabled={!round1Models.length || write.isPending}>
              <Sparkles className="h-4 w-4 mr-1" />{promptSets.length ? "Write a new set of prompts…" : "Write round 1 prompts…"}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted p-3 text-sm">
              <span>Claude (Opus 5.5) writes the prompts. About <b>{formatCost(promptEstimate)}</b> at most, usually less; it counts toward today's cap.</span>
              <Button size="sm" onClick={() => write.mutate()} disabled={write.isPending}>
                {write.isPending ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Writing (up to a minute)…</> : "Write them"}
              </Button>
              {!write.isPending && <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>}
            </div>
          )}
          {promptSets.map((s, i) => (
            <div key={s.at} className={`space-y-3 rounded-md border p-4 ${i > 0 ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-medium">{i === 0 ? "Latest set" : "Earlier set"}</span>
                <span className="text-muted-foreground">{new Date(s.at).toLocaleString()} · {s.claudeModel} · {formatCost(s.cost)} · {Math.round(s.seconds)} s</span>
              </div>
              {s.notes && <p className="text-sm rounded bg-amber-50 p-2 dark:bg-amber-950">Claude's note: {s.notes}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {s.prompts.map((p, j) => (
                  <div key={j} className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{p.modelName}</Badge>
                      <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={() => { navigator.clipboard.writeText(p.prompt); toast({ title: "Prompt copied" }); }}><Copy className="h-3.5 w-3.5" /></Button>
                    </div>
                    <p className="font-medium">{p.direction}</p>
                    <p className="whitespace-pre-wrap text-muted-foreground">{p.prompt}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
