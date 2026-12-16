// Logo Studio: logo jobs (step 2) and the Models list, the spending cap and "Test this model" (step 1).
// Admins only; the menu item shows only when ENABLE_LOGO_STUDIO is "on".
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import Header from "@/components/layout/header";
import { Link } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SOURCE_LABELS } from "@/pages/logo-job";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowDown, ArrowUp, CheckCircle2, Download, FlaskConical, Loader2, Plus, Trash2, XCircle } from "lucide-react";
import {
  LOGO_OUTPUTS, LOGO_OUTPUT_LABELS, LOGO_PROVIDERS, LOGO_PROVIDER_LABELS, LOGO_ROUND_TYPES, LOGO_ROUND_TYPE_LABELS,
  RECRAFT_VECTORIZE_PRICE, SAMPLE_TEST_PROMPT, formatCost, type LogoModel, type LogoProvider, type LogoRoundType,
} from "@shared/logoStudio";

type Status = { enabled: boolean; keys?: { provider: LogoProvider; variable: string; set: boolean }[] };
type Settings = { dailyCap: number; autoRefundUnhappy: boolean; freeRounds: number; spentToday: number };
type Picture = { mime: string; base64: string; bytes: number };
type TestResult = { picture: Picture; modelName: string; cost: number; costSource: "usage" | "price_list"; seconds: number; notes: string[]; edit?: boolean };
type SpendRow = { at: string; modelName: string; purpose: string; cost: number; seconds: number | null; ok: boolean; error: string | null };
type DraftModel = Omit<LogoModel, "id" | "sortOrder"> & { id?: string };

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

function dataUrl(p: Picture) { return `data:${p.mime};base64,${p.base64}`; }
function ext(mime: string) { return mime === "image/svg+xml" ? "svg" : mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png"; }

export default function LogoStudioPage() {
  const status = useQuery<Status>({ queryKey: ["/api/logo-studio/status"] });

  if (status.isLoading) return <div className="p-6">Loading…</div>;
  if (!status.data?.enabled) {
    return (
      <div className="flex-1 overflow-auto">
        <Header title="Logo Studio" showAddButton={false} />
        <div className="p-6 max-w-2xl">
          <Card><CardContent className="pt-6 text-sm">
            Logo Studio is off. To turn it on, set the Railway variable <code>ENABLE_LOGO_STUDIO</code> to <code>on</code> on the crm service.
          </CardContent></Card>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto">
      <Header title="Logo Studio" showAddButton={false} />
      <div className="p-6 space-y-6 max-w-6xl">
        <Tabs defaultValue="jobs">
          <TabsList>
            <TabsTrigger value="jobs">Logo jobs</TabsTrigger>
            <TabsTrigger value="models">Models and spending</TabsTrigger>
          </TabsList>
          <TabsContent value="jobs" className="space-y-6">
            <JobsCard />
          </TabsContent>
          <TabsContent value="models" className="space-y-6">
            <KeysCard keys={status.data.keys ?? []} />
            <SettingsCard />
            <ModelsCard keys={status.data.keys ?? []} />
            <SpendCard />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

type JobRow = { id: string; businessName: string; source: string; stage: string; isTest: boolean; aiCost: number; updatedAt: string };
const STAGE_LABELS: Record<string, string> = {
  questionnaire: "Questionnaire", round_1: "Round 1", round_2: "Round 2", rounds_3_5: "Rounds 3–5", final_redraw: "Final redraw", approved: "Approved",
};

function JobsCard() {
  const jobs = useQuery<JobRow[]>({ queryKey: ["/api/logo-studio/jobs"] });
  return (
    <Card>
      <CardHeader className="pb-3 flex-row items-center gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Logo jobs</CardTitle>
          <CardDescription>Start a job with the questionnaire; Claude turns it into a brief and the round 1 prompts. The full job board comes in a later step.</CardDescription>
        </div>
        <Link href="/logo-studio/jobs/new" className="ml-auto"><Button><Plus className="h-4 w-4 mr-1" />New logo job</Button></Link>
      </CardHeader>
      <CardContent>
        {jobs.isLoading ? <p className="text-sm">Loading…</p> : !jobs.data?.length ? (
          <p className="text-sm text-muted-foreground">No logo jobs yet.</p>
        ) : (
          <div className="divide-y">
            {jobs.data.map(j => (
              <Link key={j.id} href={`/logo-studio/jobs/${j.id}`} className="flex flex-wrap items-center gap-3 py-2 text-sm hover:bg-muted/50">
                <span className="font-medium">{j.businessName}</span>
                <Badge variant="secondary">{SOURCE_LABELS[j.source] ?? j.source}</Badge>
                {j.isTest && <Badge variant="outline">Test</Badge>}
                <span className="text-muted-foreground">{STAGE_LABELS[j.stage] ?? j.stage}</span>
                <span className="ml-auto text-muted-foreground">AI {formatCost(j.aiCost)} · {new Date(j.updatedAt).toLocaleDateString()}</span>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function KeysCard({ keys }: { keys: NonNullable<Status["keys"]> }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">API keys</CardTitle>
        <CardDescription>Only whether each Railway variable is set on the crm service. The keys themselves never leave the server.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        {keys.map(k => (
          <Badge key={k.provider} variant={k.set ? "secondary" : "destructive"} className="gap-1 text-sm font-normal">
            {k.set ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {LOGO_PROVIDER_LABELS[k.provider]}: {k.variable} {k.set ? "set" : "missing"}
          </Badge>
        ))}
      </CardContent>
    </Card>
  );
}

function SettingsCard() {
  const { toast } = useToast();
  const settings = useQuery<Settings>({ queryKey: ["/api/logo-studio/settings"] });
  const [cap, setCap] = useState("");
  useEffect(() => { if (settings.data) setCap(String(settings.data.dailyCap)); }, [settings.data?.dailyCap]);

  const save = useMutation({
    mutationFn: async () => {
      const s = settings.data!;
      const res = await apiRequest("PUT", "/api/logo-studio/settings", { dailyCap: Number(cap), autoRefundUnhappy: s.autoRefundUnhappy, freeRounds: s.freeRounds });
      return res.json();
    },
    onSuccess: (data) => { queryClient.setQueryData(["/api/logo-studio/settings"], data); toast({ title: "Daily cap saved" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });

  if (!settings.data) return null;
  const s = settings.data;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Spending</CardTitle>
        <CardDescription>Every paid picture counts against a daily cap (New York days). Tests count too.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-6">
        <div>
          <p className="text-sm text-muted-foreground">Spent today</p>
          <p className="text-2xl font-semibold">{formatCost(s.spentToday)}</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="cap">Daily cap ($)</Label>
          <div className="flex gap-2">
            <Input id="cap" className="w-28" type="number" min={0} step="1" value={cap} onChange={e => setCap(e.target.value)} />
            <Button variant="outline" onClick={() => save.mutate()} disabled={save.isPending || cap === String(s.dailyCap) || cap === ""}>Save</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ModelsCard({ keys }: { keys: NonNullable<Status["keys"]> }) {
  const { toast } = useToast();
  const models = useQuery<LogoModel[]>({ queryKey: ["/api/logo-studio/models"] });
  const [draft, setDraft] = useState<DraftModel[] | null>(null);
  const [testing, setTesting] = useState<LogoModel | null>(null);

  useEffect(() => {
    if (models.data) setDraft(models.data.map(({ sortOrder: _s, ...m }) => m));
  }, [models.data]);

  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/logo-studio/models", { models: draft })).json(),
    onSuccess: (data) => { queryClient.setQueryData(["/api/logo-studio/models"], data); toast({ title: "Models saved" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });

  if (!draft || !models.data) return <Card><CardContent className="pt-6">Loading models…</CardContent></Card>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(models.data.map(({ sortOrder: _s, ...m }) => m));
  const update = (i: number, patch: Partial<DraftModel>) => setDraft(d => d!.map((m, j) => j === i ? { ...m, ...patch } : m));
  const move = (i: number, by: number) => setDraft(d => {
    const list = [...d!]; const j = i + by; if (j < 0 || j >= list.length) return list;
    [list[i], list[j]] = [list[j], list[i]]; return list;
  });
  const keySet = (p: LogoProvider) => keys.find(k => k.provider === p)?.set ?? false;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Models</CardTitle>
        <CardDescription>
          Every model that's on is used in the rounds ticked. Prices are what one picture costs; OpenAI's are estimates until a test shows the real cost.
          Save changes before testing a model you just edited.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {draft.map((m, i) => {
          const saved = m.id ? models.data.find(x => x.id === m.id) : undefined;
          return (
            <div key={m.id ?? `new-${i}`} className="rounded-md border p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Switch checked={m.active} onCheckedChange={v => update(i, { active: v })} aria-label="On or off" />
                <Input className="w-64 font-medium" value={m.name} onChange={e => update(i, { name: e.target.value })} aria-label="Name" />
                <Badge variant={m.active ? "default" : "outline"}>{m.active ? "On" : "Off"}</Badge>
                <div className="ml-auto flex gap-1">
                  <Button size="icon" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => move(i, 1)} disabled={i === draft.length - 1} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setDraft(d => d!.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label>Provider</Label>
                  <Select value={m.provider} onValueChange={v => update(i, { provider: v as LogoProvider })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LOGO_PROVIDERS.map(p => <SelectItem key={p} value={p}>{LOGO_PROVIDER_LABELS[p]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Model id</Label>
                  <Input value={m.modelId} onChange={e => update(i, { modelId: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label>Price per picture ($)</Label>
                  <Input type="number" min={0} step="0.001" value={m.pricePerImage} onChange={e => update(i, { pricePerImage: Number(e.target.value) })} />
                </div>
                <div className="space-y-1">
                  <Label>New designs come back as</Label>
                  <Select value={m.output} onValueChange={v => update(i, { output: v as DraftModel["output"] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{LOGO_OUTPUTS.map(o => <SelectItem key={o} value={o}>{LOGO_OUTPUT_LABELS[o]}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                {LOGO_ROUND_TYPES.map(r => (
                  <label key={r} className="flex items-center gap-2">
                    <Checkbox checked={m.roundTypes.includes(r)} onCheckedChange={v => update(i, {
                      roundTypes: v ? [...m.roundTypes, r] : m.roundTypes.filter((x: LogoRoundType) => x !== r),
                    })} />
                    {LOGO_ROUND_TYPE_LABELS[r]}
                  </label>
                ))}
                {m.provider === "openai" && m.output === "svg" && (
                  <label className="flex items-center gap-2">
                    SVG writer model
                    <Input className="h-8 w-40" placeholder="empty = PNG" value={m.settings.svgModel ?? ""}
                      onChange={e => update(i, { settings: { ...m.settings, svgModel: e.target.value.trim() || undefined } })} />
                  </label>
                )}
                <span className="text-muted-foreground">Settings: {Object.entries(m.settings).filter(([k]) => k !== "svgModel").map(([k, v]) => `${k} ${v}`).join(", ") || "none"}</span>
                <div className="ml-auto flex items-center gap-2">
                  {!saved && <span className="text-xs text-muted-foreground">Save models first to test this one</span>}
                  {saved && !keySet(saved.provider) && <span className="text-xs text-destructive">Key not set in Railway</span>}
                  <Button size="sm" variant={testing?.id === m.id ? "secondary" : "outline"} disabled={!saved || !keySet(saved.provider)}
                    onClick={() => saved && setTesting(testing?.id === saved.id ? null : saved)}>
                    <FlaskConical className="h-4 w-4 mr-1" />{testing?.id === m.id ? "Close test" : "Test this model"}
                  </Button>
                </div>
              </div>
              {testing && testing.id === m.id && <TestPanel key={testing.id} model={testing} onClose={() => setTesting(null)} />}
            </div>
          );
        })}
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDraft(d => [...d!, {
            name: "New model", provider: "openai", modelId: "", pricePerImage: 0, active: false,
            roundTypes: ["round1", "edit", "final_touch"], output: "png", settings: {},
          }])}><Plus className="h-4 w-4 mr-1" />Add a model</Button>
          <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>Save models</Button>
          {dirty && <Button variant="ghost" onClick={() => setDraft(models.data.map(({ sortOrder: _s, ...m }) => m))}>Undo changes</Button>}
        </div>
      </CardContent>
    </Card>
  );
}

function TestPanel({ model, onClose }: { model: LogoModel; onClose: () => void }) {
  const { toast } = useToast();
  const [prompt, setPrompt] = useState(SAMPLE_TEST_PROMPT);
  const [reference, setReference] = useState<{ name: string; base64: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [vector, setVector] = useState<TestResult | null>(null);
  const autoVectorize = model.output === "png_vectorize";
  const boxRef = useRef<HTMLDivElement>(null);
  // Bring the test box into view as soon as it opens.
  useEffect(() => { boxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, []);

  const afterSpend = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/settings"] });
    queryClient.invalidateQueries({ queryKey: ["/api/logo-studio/spend"] });
  };

  const run = useMutation({
    mutationFn: async (): Promise<TestResult> => (await apiRequest("POST", `/api/logo-studio/models/${model.id}/test`, {
      prompt, reference: reference?.base64 ?? null,
    })).json(),
    onSuccess: (data) => {
      setResult(data); setVector(null); setConfirming(false); afterSpend();
      // "PNG, then SVG with Recraft Vectorize" models get their SVG straight away (already in the price shown).
      if (autoVectorize && data.picture.mime !== "image/svg+xml") vectorize.mutate(data.picture.base64);
    },
    onError: (e) => { setConfirming(false); afterSpend(); toast({ title: "Test failed", description: errorText(e), variant: "destructive" }); },
  });

  const vectorize = useMutation({
    mutationFn: async (picture: string): Promise<TestResult> => (await apiRequest("POST", "/api/logo-studio/vectorize-test", { picture })).json(),
    onSuccess: (data) => { setVector(data); afterSpend(); },
    onError: (e) => { afterSpend(); toast({ title: "Vectorize failed", description: errorText(e), variant: "destructive" }); },
  });

  const pickFile = (file: File | undefined) => {
    if (!file) return setReference(null);
    if (file.size > 8 * 1024 * 1024) return toast({ title: "Picture over 8 MB", variant: "destructive" });
    const reader = new FileReader();
    reader.onload = () => setReference({ name: file.name, base64: String(reader.result).replace(/^data:[^;]+;base64,/, "") });
    reader.readAsDataURL(file);
  };

  return (
    <div ref={boxRef} className="rounded-md border-2 border-primary/40 p-4 space-y-3 scroll-mt-4">
      <div className="flex items-center">
        <h3 className="font-semibold">Test: {model.name}</h3>
        <Button className="ml-auto" size="sm" variant="ghost" onClick={onClose}>Close</Button>
      </div>
      <Textarea rows={5} value={prompt} onChange={e => setPrompt(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Label htmlFor="ref">Build on a picture (optional, tests rounds 2–5):</Label>
        <Input id="ref" type="file" accept="image/png,image/jpeg,image/webp" className="w-auto" onChange={e => pickFile(e.target.files?.[0])} />
        {reference && <Button size="sm" variant="ghost" onClick={() => setReference(null)}>Remove {reference.name}</Button>}
        {result && !reference && result.picture.mime !== "image/svg+xml" && (
          <Button size="sm" variant="ghost" onClick={() => setReference({ name: "the result below", base64: result.picture.base64 })}>Use the result below</Button>
        )}
      </div>
      {!confirming ? (
        <Button onClick={() => setConfirming(true)} disabled={run.isPending || prompt.trim().length < 5}>Make one test picture…</Button>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted p-3 text-sm">
          <span>This makes one picture with {model.name}{reference ? " (building on your picture)" : ""} and costs about <b>{formatCost(model.pricePerImage)}</b>{autoVectorize ? <> plus {formatCost(RECRAFT_VECTORIZE_PRICE)} to turn it into SVG with Recraft Vectorize</> : null}. It counts toward today's cap.</span>
          <Button size="sm" onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Making it (can take a minute)…</> : "Run it"}
          </Button>
          {!run.isPending && <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {result && (
          <ResultBox result={result} title={result.edit ? "Built on your picture" : "New design"} fileName={`test-${model.modelId}`}>
            {result.picture.mime !== "image/svg+xml" && !vector && (
              <Button size="sm" variant="outline" onClick={() => vectorize.mutate(result.picture.base64)} disabled={vectorize.isPending}>
                {vectorize.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                Turn into SVG with Recraft Vectorize ({formatCost(RECRAFT_VECTORIZE_PRICE)})
              </Button>
            )}
          </ResultBox>
        )}
        {vectorize.isPending && autoVectorize && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Turning it into SVG with Recraft Vectorize…</div>}
        {vector && <ResultBox result={vector} title="Vectorized (SVG)" fileName={`test-${model.modelId}-vector`} />}
      </div>
    </div>
  );
}

function ResultBox({ result, title, fileName, children }: { result: TestResult; title: string; fileName: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      {/* Shown with <img>, so an SVG can't run anything. Checkerboard shows transparency. */}
      <div className="rounded-md border bg-[length:16px_16px] bg-[linear-gradient(45deg,#eee_25%,transparent_25%,transparent_75%,#eee_75%),linear-gradient(45deg,#eee_25%,transparent_25%,transparent_75%,#eee_75%)] bg-[position:0_0,8px_8px] p-2">
        <img src={dataUrl(result.picture)} alt={title} className="mx-auto max-h-96" />
      </div>
      <p className="text-sm">
        {result.picture.mime === "image/svg+xml" ? "SVG" : result.picture.mime.replace("image/", "").toUpperCase()} · {(result.picture.bytes / 1024).toFixed(0)} KB ·{" "}
        {formatCost(result.cost)} {result.costSource === "usage" ? "(from the provider's bill)" : "(from the price list)"} · {result.seconds.toFixed(1)} s
      </p>
      {result.notes.map(n => <p key={n} className="text-xs text-muted-foreground">{n}</p>)}
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" asChild>
          <a href={dataUrl(result.picture)} download={`${fileName}.${ext(result.picture.mime)}`}><Download className="h-4 w-4 mr-1" />Download</a>
        </Button>
        {children}
      </div>
    </div>
  );
}

function SpendCard() {
  const spend = useQuery<SpendRow[]>({ queryKey: ["/api/logo-studio/spend"] });
  if (!spend.data?.length) return null;
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">Recent paid calls</CardTitle></CardHeader>
      <CardContent>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted-foreground"><th className="py-1">When</th><th>Model</th><th>For</th><th>Cost</th><th>Time</th><th>Result</th></tr></thead>
          <tbody>
            {spend.data.map((r, i) => (
              <tr key={i} className="border-t align-top">
                <td className="py-1 whitespace-nowrap">{new Date(r.at + (String(r.at).endsWith("Z") ? "" : "Z")).toLocaleString()}</td>
                <td>{r.modelName}</td>
                <td>{r.purpose}</td>
                <td>{formatCost(r.cost)}</td>
                <td>{r.seconds == null ? "" : `${r.seconds.toFixed(1)} s`}</td>
                <td className={r.ok ? "" : "text-destructive"}>{r.ok ? "OK" : r.error === "running" ? "Running…" : r.error}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
