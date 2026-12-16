// Logo Studio build step 4: the bake-off compares the three models only (Seann, Dec 15: no Artlist,
// no uploads). How often each model's concept was picked, and Seann's 1-5 stars for every concept of
// the latest round, so a model that also got it right gets credit even when he could pick only one.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Star } from "lucide-react";
import type { Round } from "./rounds-panel";

export type Bakeoff = { scores: Record<string, { stars: number; note: string | null }> };

const fileUrl = (key: string) => `/api/logo-studio/files/${key}`;

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

export function BakeoffCard({ jobId, bakeoff, rounds, onChange }: {
  jobId: string; bakeoff: Bakeoff; rounds: Round[]; onChange: () => void;
}) {
  if (!rounds.length) return null;
  const all = rounds.flatMap(r => r.concepts.map(c => ({ ...c, round: r.roundNumber })));
  const models = [...new Set(all.map(c => c.modelName))];
  const rows = models.map(m => {
    const mine = all.filter(c => c.modelName === m);
    const scored = mine.map(c => bakeoff.scores[c.id]?.stars).filter((s): s is number => !!s);
    return {
      model: m,
      made: mine.filter(c => c.status === "ready").length,
      picked: mine.filter(c => c.picked).map(c => c.round),
      firstTry: mine.filter(c => c.status === "ready" && !c.files.attempts?.length).length,
      stars: scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null,
      cost: mine.reduce((a, c) => a + Number(c.cost || 0), 0),
    };
  });
  // Stars for the last regular round and, once made, the Final redraw.
  const lastRegular = Math.max(...rounds.filter(r => r.kind !== "redraw").map(r => r.roundNumber));
  const starRounds = rounds.filter(r => r.roundNumber >= lastRegular);
  const latestReady = starRounds.flatMap(r => r.concepts.filter(c => c.status === "ready" && c.files.png)
    .map(c => ({ ...c, label: `${c.modelName} · ${r.kind === "redraw" ? "Final redraw" : `round ${r.roundNumber}`}` })));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Bake-off: the three models</CardTitle>
        <CardDescription>
          Picks so far, and your stars for each concept of round {lastRegular}{starRounds.some(r => r.kind === "redraw") ? " and the Final redraw" : ""}. Give every model that got it right its stars,
          even the ones you couldn't pick. Stars cost nothing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr><th className="py-1">Model</th><th>Concepts shown</th><th>Passed QA first try</th><th>Picked in round</th><th>Your stars (average)</th><th>Cost</th></tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.model} className="border-t">
                <td className="py-1.5 font-medium">{r.model}</td>
                <td>{r.made}</td>
                <td>{r.firstTry}</td>
                <td>{r.picked.length ? r.picked.join(", ") : "—"}</td>
                <td>{r.stars === null ? "—" : r.stars.toFixed(1)}</td>
                <td>${r.cost.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {latestReady.map(c => (
            <EntryCard key={c.id} jobId={jobId} id={c.id} png={c.files.png!} title={c.label} picked={c.picked}
              score={bakeoff.scores[c.id]} onChange={onChange} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function EntryCard({ jobId, id, png, title, picked, score, onChange }: {
  jobId: string; id: string; png: string; title: string; picked: boolean;
  score?: { stars: number; note: string | null }; onChange: () => void;
}) {
  const { toast } = useToast();
  const [stars, setStars] = useState<number>(score?.stars ?? 0);
  const [note, setNote] = useState<string>(score?.note ?? "");
  const changed = stars !== (score?.stars ?? 0) || note !== (score?.note ?? "");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `/api/logo-studio/jobs/${jobId}/bakeoff-score`, { entry: id, stars, note: note.trim() || null })).json(),
    onSuccess: () => { onChange(); toast({ title: "Score saved" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  return (
    <div className={`space-y-2 rounded-md border p-2 text-sm ${picked ? "ring-2 ring-primary" : ""}`}>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-white">
        <img src={fileUrl(png)} alt={title} className="h-full w-full object-contain" loading="lazy" />
      </div>
      <div className="flex items-center gap-2">
        <Badge variant="secondary">{title}</Badge>
        {picked && <Badge>Your pick</Badge>}
      </div>
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" onClick={() => setStars(n)} title={`${n} star${n > 1 ? "s" : ""}`}>
            <Star className={`h-5 w-5 ${n <= stars ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`} />
          </button>
        ))}
      </div>
      <Textarea rows={2} maxLength={500} placeholder="Why this score?" value={note} onChange={e => setNote(e.target.value)} />
      {changed && stars > 0 && <Button size="sm" className="h-7" onClick={() => save.mutate()} disabled={save.isPending}>Save score</Button>}
    </div>
  );
}
