// Client page → Tech profile: the "Setup questionnaire: your tech" answers (Dec 3).
// Wording exactly as in docs/TECH-QUESTIONNAIRE.md. Never passwords.
import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { AlertTriangle } from "lucide-react";
import { TECH_FOOTER, TECH_INTRO, TECH_QUESTIONS, accessFlags, questionApplies, type TechProfile } from "@shared/techProfile";

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const show = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(", ") : v) || "—";

/** The warning shown above the checklist when questions 8–10 could block onboarding. */
export function AccessWarning({ profile }: { profile: TechProfile | null }) {
  const flags = accessFlags(profile);
  if (!flags.length) return null;
  return (
    <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200" data-testid="access-warning">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Sort these out before the setup call (they can block onboarding):</p>
        <ul className="list-disc pl-5">
          {flags.map(f => <li key={f.n}>{f.n}. {f.question}: <b>{f.answer}</b></li>)}
        </ul>
      </div>
    </div>
  );
}

export function TechProfileCard({ clientId, profile }: { clientId: string; profile: TechProfile | null }) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<TechProfile["answers"]>(profile?.answers ?? {});
  const [aiOther, setAiOther] = useState(profile?.aiToolsOther ?? "");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `/api/clients/${clientId}/tech`, { answers, aiToolsOther: aiOther })).json(),
    onSuccess: () => {
      toast({ title: "Tech profile saved" });
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/clients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/client-needs"] });
    },
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });

  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const makeLink = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/clients/${clientId}/questionnaire-link`)).json() as Promise<{ url: string; expiresAt: string }>,
    onSuccess: async r => {
      setLink(r);
      try { await navigator.clipboard.writeText(r.url); toast({ title: "Link copied", description: "Paste it into an email or text to the owner." }); }
      catch { toast({ title: "Link ready", description: "Copy it from the box below." }); }
    },
    onError: e => toast({ title: "No link made", description: errorText(e), variant: "destructive" }),
  });

  const sections = Array.from(new Set(TECH_QUESTIONS.map(q => q.section)));
  const set = (key: string, v: string | string[]) => setAnswers({ ...answers, [key]: v });
  const toggle = (key: string, option: string) => {
    const cur = Array.isArray(answers[key]) ? (answers[key] as string[]) : [];
    set(key, cur.includes(option) ? cur.filter(o => o !== option) : [...cur, option]);
  };

  return (
    <Card data-testid="card-tech-profile">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div>
          <CardTitle>Tech profile</CardTitle>
          <CardDescription>
            {profile?.updatedAt
              ? [
                  profile.ownerFirstSentAt ? `Sent by the owner ${new Date(profile.ownerFirstSentAt).toLocaleDateString()}` : "From the setup questionnaire",
                  profile.ownerChangedAt ? `changed by the owner ${new Date(profile.ownerChangedAt).toLocaleDateString()}${(profile.ownerChanges ?? 0) > 1 ? ` (${profile.ownerChanges} times)` : ""}` : null,
                  profile.updatedBy !== "owner" ? `last edited in the CRM ${new Date(profile.updatedAt).toLocaleDateString()}` : null,
                ].filter(Boolean).join(", ") + "."
              : "Setup questionnaire: your tech. Not filled in yet: send the owner the link, or fill it in together."}
          </CardDescription>
        </div>
        {!editing && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => makeLink.mutate()} disabled={makeLink.isPending} data-testid="button-copy-questionnaire-link">Copy questionnaire link</Button>
            <Button size="sm" variant="outline" onClick={() => { setAnswers(profile?.answers ?? {}); setAiOther(profile?.aiToolsOther ?? ""); setEditing(true); }} data-testid="button-edit-tech">{profile ? "Edit" : "Fill in"}</Button>
          </div>
        )}
      </CardHeader>
      {link && !editing && (
        <div className="mx-6 mb-2 rounded-md border bg-muted/40 p-3 text-xs">
          <p className="mb-1">Send this to the owner by email or text. It works for this business only, needs no login, and expires {new Date(link.expiresAt).toLocaleDateString()}.</p>
          <Input readOnly className="h-8 text-xs" value={link.url} onFocus={e => e.currentTarget.select()} />
        </div>
      )}
      <CardContent className="space-y-4 text-sm">
        {!editing ? (
          profile ? (
            <dl className="grid gap-x-6 gap-y-1 md:grid-cols-2">
              {TECH_QUESTIONS.filter(q => questionApplies(q, profile.answers)).map(q => (
                <div key={q.key} className="flex gap-2 border-b py-1 last:border-0">
                  <dt className="w-1/2 text-muted-foreground">{q.n}. {q.label}</dt>
                  <dd className="w-1/2">{show(profile.answers[q.key])}{q.key === "aiTools" && profile.aiToolsOther ? ` (${profile.aiToolsOther})` : ""}</dd>
                </div>
              ))}
            </dl>
          ) : <p className="text-muted-foreground">Fill it in with the owner on the setup call, or from their questionnaire answers.</p>
        ) : (
          <>
            <p className="text-muted-foreground">{TECH_INTRO}</p>
            {sections.map(section => (
              <div key={section} className="space-y-3">
                <h4 className="font-semibold">{section}</h4>
                {TECH_QUESTIONS.filter(q => q.section === section && questionApplies(q, answers)).map(q => (
                  <div key={q.key} className="space-y-1">
                    <p className="font-medium">{q.n}. {q.label}{q.kind === "multi" ? " (more than one is fine)" : ""}</p>
                    {q.kind === "text" ? (
                      <Textarea rows={2} value={(answers[q.key] as string) ?? ""} onChange={e => set(q.key, e.target.value)} />
                    ) : q.kind === "multi" ? (
                      <div className="flex flex-wrap gap-3">
                        {q.options!.map(o => (
                          <label key={o} className="flex items-center gap-1.5">
                            <Checkbox checked={Array.isArray(answers[q.key]) && (answers[q.key] as string[]).includes(o)} onCheckedChange={() => toggle(q.key, o)} />{o}
                          </label>
                        ))}
                        {q.otherText && Array.isArray(answers[q.key]) && (answers[q.key] as string[]).includes(q.otherText) && (
                          <Input className="h-8 max-w-xs" placeholder="Which?" value={aiOther} onChange={e => setAiOther(e.target.value)} />
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {q.options!.map(o => (
                          <Button key={o} type="button" size="sm" variant={answers[q.key] === o ? "default" : "outline"} className="h-8" onClick={() => set(q.key, answers[q.key] === o ? "" : o)}>{o}</Button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{TECH_FOOTER}</p>
            <div className="flex gap-2">
              <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="button-save-tech">Save</Button>
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

type Need = { clientId: string; business: string; status: string; answeredAt: string | null; headache: string; wish: string };

/** Clients list → Client needs: answers to 15 and 16 from every client, for a monthly review. */
export function ClientNeedsCard() {
  const { data: needs = [] } = useQuery<Need[]>({ queryKey: ["/api/client-needs"] });
  return (
    <Card data-testid="card-client-needs">
      <CardHeader>
        <CardTitle>Client needs</CardTitle>
        <CardDescription>What clients said in the tech questionnaire (questions 15 and 16). Review it monthly for help articles and new services.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {needs.length === 0 ? <p className="text-muted-foreground">No answers yet.</p> : needs.map(n => (
          <div key={n.clientId} className="rounded-md border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/clients/${n.clientId}`} className="font-medium underline">{n.business}</Link>
              {n.answeredAt && <span className="text-xs text-muted-foreground">{new Date(n.answeredAt).toLocaleDateString()}</span>}
            </div>
            {n.headache && <p><span className="text-muted-foreground">Biggest tech headache:</span> {n.headache}</p>}
            {n.wish && <p><span className="text-muted-foreground">Would like to do online:</span> {n.wish}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
