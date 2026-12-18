// Settings → Coach messages (Step 7d): the library the owner coach uses. Each message has versions
// (the coach picks one this client hasn't had) and an Approved switch: unapproved messages can't be sent.
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Plus, Trash2 } from "lucide-react";
import { COACH_KIND_LABELS, COACH_TOKENS, coachKey, wordWarnings, type CoachKind } from "@shared/coach";

interface Msg { key: string; kind: CoachKind; checklistItemId: string | null; versions: string[]; approved: boolean; active: boolean }
interface Data { messages: Msg[]; ownerItems: { id: string; title: string; ownerStep: string | null; who: string }[] }

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const GENERAL: CoachKind[] = ["welcome", "ask", "reminder", "done", "progress", "progress_none"];
const QUERY = ["/api/admin/coach-messages"];

export function CoachMessagesEditor() {
  const { data } = useQuery<Data>({ queryKey: QUERY });
  if (!data) return null;
  const find = (kind: CoachKind, itemId: string | null) => data.messages.find(m => m.key === coachKey(kind, itemId));
  return (
    <Card data-testid="card-coach-messages">
      <CardHeader>
        <CardTitle>Coach messages</CardTitle>
        <CardDescription>
          What the Owner coach on each client page offers you to send. Write 1–3 versions of each so it never sounds canned; the coach picks one
          that client hasn't had. Only <b>approved</b> messages can be sent. Fill-ins: {COACH_TOKENS.join(" ")}. [First_Name] comes from the contact
          (or the Research owner name when Supported). [Measured_Facts] lists only what got better on the client's before-and-after card.
          Praise only real things; never promise results.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">For every client</h4>
          {GENERAL.map(k => <MessageEditor key={k} kind={k} itemId={null} title={COACH_KIND_LABELS[k] + (k === "ask" || k === "done" ? " (any step without its own)" : "")} msg={find(k, null)} />)}
        </div>
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">For a particular owner step</h4>
          <p className="text-xs text-muted-foreground">Steps without their own message use the general Ask or Well done above.</p>
          {data.ownerItems.map(i => (
            <div key={i.id} className="space-y-2 rounded-md border p-3">
              <p className="text-sm font-medium">{i.title}</p>
              {i.ownerStep && <p className="text-xs text-muted-foreground">{i.ownerStep}</p>}
              <MessageEditor kind="ask" itemId={i.id} title="Ask" msg={find("ask", i.id)} compact />
              <MessageEditor kind="done" itemId={i.id} title="Well done" msg={find("done", i.id)} compact />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function MessageEditor({ kind, itemId, title, msg, compact }: { kind: CoachKind; itemId: string | null; title: string; msg?: Msg; compact?: boolean }) {
  const { toast } = useToast();
  const [versions, setVersions] = useState<string[]>([]);
  const [approved, setApproved] = useState(false);
  const [open, setOpen] = useState(!compact);
  useEffect(() => { setVersions(msg?.versions?.length ? msg.versions : []); setApproved(msg?.approved ?? false); }, [msg]);
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/admin/coach-messages", { kind, checklistItemId: itemId, versions, approved })).json(),
    onSuccess: () => { toast({ title: "Saved" }); queryClient.invalidateQueries({ queryKey: QUERY }); },
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  const warnings = [...new Set(versions.flatMap(wordWarnings))];
  const has = !!msg?.versions?.length;

  if (compact && !open) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="w-20 text-muted-foreground">{title}:</span>
        <span className="text-muted-foreground">{has ? `${msg!.versions.length} version${msg!.versions.length > 1 ? "s" : ""}${msg!.approved ? ", approved" : ", not approved"}` : "uses the general one"}</span>
        <Button size="sm" variant="link" className="h-auto p-0" onClick={() => { if (!has) setVersions([""]); setOpen(true); }}>{has ? "Edit" : "Write its own"}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-md border p-3" data-testid={`coach-editor-${kind}${itemId ? "-item" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <label className="flex items-center gap-2 text-sm">Approved <Switch checked={approved} onCheckedChange={setApproved} /></label>
      </div>
      {versions.map((v, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-2 w-5 text-xs text-muted-foreground">{String.fromCharCode(65 + i)}</span>
          <Textarea rows={3} value={v} onChange={e => setVersions(versions.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button size="icon" variant="ghost" onClick={() => setVersions(versions.filter((_, j) => j !== i))} aria-label="Remove version"><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      {warnings.length > 0 && <p className="text-xs text-amber-700">Check the wording: {warnings.join("; ")}.</p>}
      <div className="flex flex-wrap gap-2">
        {versions.length < 6 && <Button size="sm" variant="outline" onClick={() => setVersions([...versions, ""])}><Plus className="mr-1 h-4 w-4" />Add a version</Button>}
        <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>Save</Button>
        {compact && <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button>}
      </div>
      {itemId && !versions.some(v => v.trim()) && <p className="text-xs text-muted-foreground">Save with no versions to go back to the general message.</p>}
    </div>
  );
}
