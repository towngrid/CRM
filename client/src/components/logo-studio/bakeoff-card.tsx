// Logo Studio build step 4: the bake-off. The Studio's pick side by side with logos Seann made in
// other tools (Artlist, a logo maker), each with Seann's 1-5 stars and a note.
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Loader2, Star, Trash2, Upload } from "lucide-react";

export type OutsideResult = { id: string; key: string; source: string; label: string; note: string | null; at: string };
export type Bakeoff = { outside: OutsideResult[]; scores: Record<string, { stars: number; note: string | null }> };

const SOURCES: Record<string, string> = { artlist: "Artlist", logo_maker: "Logo maker", other: "Other tool" };
const MAX_BYTES = 10 * 1024 * 1024;
const fileUrl = (key: string) => `/api/logo-studio/files/${key}`;

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const readAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error("That file couldn't be read."));
  reader.readAsDataURL(file);
});

export function BakeoffCard({ jobId, bakeoff, studio, onChange }: {
  jobId: string; bakeoff: Bakeoff;
  studio: { id: string; png: string; model: string; picked: boolean }[]; // the Studio's last-round concepts, one per model
  onChange: () => void;
}) {
  const { toast } = useToast();
  const [source, setSource] = useState("artlist");
  const [label, setLabel] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const add = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a picture first.");
      if (file.size > MAX_BYTES) throw new Error("That picture is over 10 MB. Save a smaller copy and try again.");
      const dataUrl = await readAsDataUrl(file);
      return (await apiRequest("POST", `/api/logo-studio/jobs/${jobId}/outside`, { source, label: label.trim(), note: note.trim() || null, dataUrl })).json();
    },
    onSuccess: () => { setLabel(""); setNote(""); setFile(null); setInputKey(k => k + 1); onChange(); toast({ title: "Added to the bake-off" }); },
    onError: (e) => toast({ title: "Not added", description: errorText(e), variant: "destructive" }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/logo-studio/jobs/${jobId}/outside/${id}`)).json(),
    onSuccess: onChange,
    onError: (e) => toast({ title: "Not removed", description: errorText(e), variant: "destructive" }),
  });

  const entries = [
    ...studio.map(c => ({ id: c.id, png: c.png, title: "Logo Studio", sub: c.model + (c.picked ? " (your pick)" : ""), note: null as string | null, removable: false, studio: true })),
    ...bakeoff.outside.map(o => ({ id: o.id, png: o.key, title: SOURCES[o.source] ?? o.source, sub: o.label, note: o.note, removable: true, studio: false })),
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Bake-off</CardTitle>
        <CardDescription>
          Add the logos you made for this business in other tools, then give each one stars. The Studio's concepts from its latest round come first, one per model,
          so a model that also got it right gets its own stars even if you could only pick one. Adding pictures costs nothing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {entries.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map(e => (
              <EntryCard key={e.id} jobId={jobId} entry={e} score={bakeoff.scores[e.id]} onChange={onChange}
                onRemove={e.removable ? () => { if (window.confirm(`Remove "${e.sub}" from the bake-off?`)) remove.mutate(e.id); } : undefined} />
            ))}
          </div>
        )}

        <div className="space-y-3 rounded-md border p-4">
          <p className="text-sm font-medium">Add a logo from another tool</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Made with</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(SOURCES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Name</Label>
              <Input className="w-56" maxLength={80} placeholder='e.g. "Artlist, try 2"' value={label} onChange={e => setLabel(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Picture (PNG, JPG, WEBP or SVG, up to 10 MB)</Label>
              <Input key={inputKey} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="w-72"
                onChange={e => setFile(e.target.files?.[0] ?? null)} />
            </div>
          </div>
          <Textarea rows={2} maxLength={500} placeholder="Note (optional): what you asked the tool for, how long it took, what it cost…" value={note} onChange={e => setNote(e.target.value)} />
          <Button size="sm" onClick={() => add.mutate()} disabled={!file || !label.trim() || add.isPending}>
            {add.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}Add to the bake-off
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function EntryCard({ jobId, entry, score, onChange, onRemove }: {
  jobId: string; entry: { id: string; png: string; title: string; sub: string; note: string | null; studio: boolean };
  score?: { stars: number; note: string | null }; onChange: () => void; onRemove?: () => void;
}) {
  const { toast } = useToast();
  const [stars, setStars] = useState<number>(score?.stars ?? 0);
  const [note, setNote] = useState<string>(score?.note ?? "");
  const changed = stars !== (score?.stars ?? 0) || note !== (score?.note ?? "");
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", `/api/logo-studio/jobs/${jobId}/bakeoff-score`, { entry: entry.id, stars, note: note.trim() || null })).json(),
    onSuccess: () => { onChange(); toast({ title: "Score saved" }); },
    onError: (e) => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });
  return (
    <div className={`space-y-2 rounded-md border p-2 text-sm ${entry.studio ? "border-primary" : ""}`}>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded bg-white">
        <img src={fileUrl(entry.png)} alt={entry.sub} className="h-full w-full object-contain" loading="lazy" />
      </div>
      <div className="flex items-center gap-2">
        <Badge variant={entry.studio ? "default" : "secondary"}>{entry.title}</Badge>
        <span className="truncate">{entry.sub}</span>
        {onRemove && <Button size="sm" variant="ghost" className="ml-auto h-7" onClick={onRemove} title="Remove"><Trash2 className="h-3.5 w-3.5" /></Button>}
      </div>
      {entry.note && <p className="text-xs text-muted-foreground">{entry.note}</p>}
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
