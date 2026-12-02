// Settings → 30-day checklist (Step 7a): the master list each new client gets a copy of.
// Existing clients keep their own copy; "Planned" items stay hidden until they're offered.
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ChecklistItem } from "@shared/schema";

type Row = { id?: string; section: string; title: string; who: "towngrid" | "owner" | "both"; ownerStep: string; planned: boolean; active: boolean; siteMode: "towngrid_site" | "keep_site" | null };

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

export function ChecklistEditor() {
  const { toast } = useToast();
  const { data } = useQuery<ChecklistItem[]>({ queryKey: ["/api/checklist-items"] });
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (data) setRows(data.filter(r => r.active).map(r => ({
      id: r.id, section: r.section, title: r.title, who: r.who === "owner" || r.who === "both" ? r.who : "towngrid",
      ownerStep: r.ownerStep ?? "", planned: r.planned, active: r.active,
      siteMode: r.siteMode === "towngrid_site" || r.siteMode === "keep_site" ? r.siteMode : null,
    })));
  }, [data]);

  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/admin/checklist-items", { items: rows })).json(),
    onSuccess: () => { toast({ title: "Checklist saved", description: "New clients get this list. Existing clients keep theirs." }); queryClient.invalidateQueries({ queryKey: ["/api/checklist-items"] }); },
    onError: e => toast({ title: "Not saved", description: errorText(e), variant: "destructive" }),
  });

  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
  };

  return (
    <Card data-testid="card-checklist-editor">
      <CardHeader>
        <CardTitle>30-day checklist</CardTitle>
        <CardDescription>
          The list every new client gets when its deal moves to Won. Existing clients keep their own copy.
          Tick "Planned" to hide an item until it's offered. "Owner" items are the small steps the owner does; describe the step in plain words.
          The path column limits an item to clients getting a TownGrid site or keeping their own site.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.id ?? `new-${i}`} className="grid gap-2 rounded-md border p-2 md:grid-cols-[140px_1fr_130px_150px_auto]">
            <Input className="h-8" value={r.section} onChange={e => set(i, { section: e.target.value })} aria-label="Section" />
            <div className="space-y-1">
              <Input className="h-8" value={r.title} onChange={e => set(i, { title: e.target.value })} aria-label="Item" />
              {r.who !== "towngrid" && (
                <Input className="h-8 text-xs" placeholder="The owner's small step, e.g. accept Google's manager invite" value={r.ownerStep} onChange={e => set(i, { ownerStep: e.target.value })} aria-label="Owner's step" />
              )}
            </div>
            <Select value={r.who} onValueChange={v => set(i, { who: v as Row["who"] })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="towngrid">TownGrid</SelectItem><SelectItem value="owner">Owner</SelectItem><SelectItem value="both">Owner + TownGrid</SelectItem></SelectContent>
            </Select>
            <Select value={r.siteMode ?? "all"} onValueChange={v => set(i, { siteMode: v === "all" ? null : v as Row["siteMode"] })}>
              <SelectTrigger className="h-8" aria-label="Website path"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Every client</SelectItem><SelectItem value="towngrid_site">TownGrid site only</SelectItem><SelectItem value="keep_site">Keep their site only</SelectItem></SelectContent>
            </Select>
            <div className="flex items-center gap-1">
              <label className="flex items-center gap-1 text-xs"><Checkbox checked={r.planned} onCheckedChange={v => set(i, { planned: v === true })} />Planned</label>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setRows([...rows, { section: rows[rows.length - 1]?.section ?? "Getting set up", title: "", who: "towngrid", ownerStep: "", planned: false, active: true, siteMode: null }])}><Plus className="mr-1 h-4 w-4" />Add an item</Button>
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending || rows.some(r => !r.title.trim() || !r.section.trim())} data-testid="button-save-checklist">Save checklist</Button>
        </div>
      </CardContent>
    </Card>
  );
}
