// Client page → Photos and videos (Step 7e, docs/STEP-7E-PLAN.md; rules from docs/PHOTOS-AND-VIDEO.md).
// Files live in the private photo bucket; previews and full files open through short-lived private links.
import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { AlertTriangle, Copy, Download, ExternalLink, Film, ImageOff, Trash2, Upload } from "lucide-react";
import {
  COMMON_SPOTS, HONESTY_RULE, LIGHT_TOUCH_RULE, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, PHOTO_STATUS_LABELS, SHOT_LIST,
  SOURCE_RULE, SPOT_TYPE_LABELS, USED_ON_LABELS, kindForType, statusBlockers,
  type PhotoStatus, type SpotType, type UsedOn, type VideoRetention,
} from "@shared/clientPhotos";
import type { ClientPhoto } from "@shared/schema";

type PhotoRow = ClientPhoto & {
  previewUrl: string | null; editedPreviewUrl: string | null; retention: VideoRetention;
  blockers: { approved: string[]; in_use: string[] };
};
interface PhotosData { connected: boolean; missing: string[]; counts: { photos: number; videos: number; text: string }; photos: PhotoRow[] }

function errorText(error: unknown): string {
  const raw = String((error as Error)?.message ?? error).replace(/^\d{3}:\s*/, "");
  try { return JSON.parse(raw).message ?? raw; } catch { return raw; }
}

const day = (d: Date | string) => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const fileUrl = (clientId: string, p: { id: string }, which: "original" | "edited", download = false) =>
  `/api/clients/${clientId}/photos/${p.id}/file?which=${which}${download ? "&download=1" : ""}`;

/** Uploads with a progress bar (videos can be 200 MB). */
function uploadWithProgress(url: string, form: FormData, onProgress: (pct: number) => void): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body: any = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body); else reject(new Error(body?.message ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed: the connection dropped"));
    xhr.send(form);
  });
}

/** Files too big or of the wrong kind are refused before anything is sent. */
function checkFiles(files: File[]): { ok: File[]; refused: string[] } {
  const ok: File[] = [];
  const refused: string[] = [];
  for (const f of files) {
    const kind = kindForType(f.type);
    if (!kind) refused.push(`${f.name}: not a photo or video`);
    else if (f.size > (kind === "video" ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES)) refused.push(`${f.name}: too big (${kind === "video" ? "videos up to 200 MB" : "photos up to 25 MB"})`);
    else ok.push(f);
  }
  return { ok, refused };
}

function retentionText(p: PhotoRow): string | null {
  if (p.kind !== "video" || !p.keepUntil) return null;
  if (p.fileDeletedAt) return `File deleted ${day(p.fileDeletedAt)}`;
  if (p.retention === "held") return "90 days old and not used yet: kept until you decide";
  if (p.retention === "heads_up") return `Deletes around ${day(p.keepUntil)} unless you use it`;
  return `Added ${day(p.createdAt)} · deletes around ${day(p.keepUntil)}`;
}

export function PhotosCard({ clientId }: { clientId: string }) {
  const { toast } = useToast();
  const key = [`/api/clients/${clientId}/photos`];
  const { data } = useQuery<PhotosData>({ queryKey: key });
  const [sentBy, setSentBy] = useState<"seann" | "owner">("seann");
  const [progress, setProgress] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showShots, setShowShots] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: [`/api/clients/${clientId}/timeline`] });
    queryClient.invalidateQueries({ queryKey: ["/api/client-photo-warnings"] });
  };

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const { ok, refused } = checkFiles(Array.from(list));
    if (refused.length) toast({ title: "Some files were left out", description: refused.join("\n"), variant: "destructive" });
    if (!ok.length) return;
    if (ok.length > 20) { toast({ title: "Up to 20 files at a time", variant: "destructive" }); return; }
    const form = new FormData();
    form.append("sentBy", sentBy); // fields before files, so the server reads it first
    for (const f of ok) form.append("files", f, f.name);
    setProgress(0);
    try {
      const r = await uploadWithProgress(`/api/clients/${clientId}/photos`, form, setProgress);
      const bad = (r.refused ?? []) as Array<{ name: string; reason: string }>;
      toast({ title: `${r.saved} file${r.saved === 1 ? "" : "s"} added`, description: bad.length ? bad.map(b => `${b.name}: ${b.reason}`).join("\n") : undefined, variant: bad.length ? "destructive" : undefined });
    } catch (err) {
      toast({ title: "Upload failed", description: errorText(err), variant: "destructive" });
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
      refresh();
    }
  }

  const photos = data?.photos ?? [];
  const held = photos.filter(p => p.retention === "held").length;
  const headsUp = photos.filter(p => p.retention === "heads_up").length;
  const open = photos.find(p => p.id === openId) ?? null;
  const shotText = `Photos (at least 10):\n${SHOT_LIST.photos.map(s => `- ${s}`).join("\n")}\n\nShort videos (2 or 3, ${SHOT_LIST.videoLength}):\n${SHOT_LIST.videos.map(s => `- ${s}`).join("\n")}\n\nOnly send photos of people who said it's OK to be on the website.`;

  return (
    <Card data-testid="photos-card">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex-1">Photos and videos</CardTitle>
          {data && <Badge variant="outline" data-testid="text-photo-counts">{data.counts.text}</Badge>}
        </div>
        <CardDescription>
          Every photo and short video for this client, with where it's going and who said OK. Edited versions sit next to the original.
          Videos are deleted 90 days after they're added once they've been used; an unused one is never deleted without asking you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {data && !data.connected ? (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground" data-testid="text-photos-not-connected">
            Photo storage isn't connected yet. Railway variables still to set on the crm service: {data.missing.join(", ")}.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input ref={input} type="file" multiple accept="image/*,video/*" className="hidden" onChange={e => upload(e.target.files)} data-testid="input-photo-files" />
            <Button size="sm" onClick={() => input.current?.click()} disabled={progress != null || !data} data-testid="button-add-photos">
              <Upload className="mr-1 h-4 w-4" />Add photos or videos
            </Button>
            <span className="text-sm text-muted-foreground">sent by</span>
            <Select value={sentBy} onValueChange={v => setSentBy(v as "seann" | "owner")}>
              <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="seann">Me</SelectItem><SelectItem value="owner">The owner</SelectItem></SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">Photos up to 25 MB, videos up to 200 MB, 20 at a time.</span>
            {progress != null && <div className="w-full"><Progress value={progress} /><p className="mt-1 text-xs text-muted-foreground">Uploading… {progress}%{progress === 100 ? " (saving)" : ""}</p></div>}
          </div>
        )}

        <div>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setShowShots(!showShots)}>{showShots ? "Hide" : "Show"} the shot list to send the owner</Button>
          {showShots && (
            <div className="mt-2 rounded-md bg-muted/50 p-3 text-sm">
              <pre className="whitespace-pre-wrap font-sans">{shotText}</pre>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => { navigator.clipboard.writeText(shotText); toast({ title: "Shot list copied" }); }}><Copy className="mr-1 h-4 w-4" />Copy</Button>
            </div>
          )}
        </div>

        {(held > 0 || headsUp > 0) && (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="text-video-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {held > 0 && <>{held} video{held === 1 ? " is" : "s are"} 90 days old but {held === 1 ? "hasn't" : "haven't"} been used yet. Open {held === 1 ? "it" : "each"} to choose: use it, not using, keep 30 more days, or delete now. </>}
              {headsUp > 0 && <>{headsUp} unused video{headsUp === 1 ? "" : "s"} reach 90 days within a week.</>}
            </span>
          </div>
        )}

        {photos.length === 0 ? (
          data?.connected ? <p className="text-sm text-muted-foreground">Nothing added yet.</p> : null
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {photos.map(p => (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="group overflow-hidden rounded-md border text-left hover:shadow-md" data-testid={`photo-tile-${p.id}`}>
                <div className="flex aspect-square items-center justify-center bg-muted">
                  {p.fileDeletedAt ? <span className="p-2 text-center text-xs text-muted-foreground">File deleted</span>
                    : (p.editedPreviewUrl && !p.useOriginal ? p.editedPreviewUrl : p.previewUrl)
                      ? <img src={(p.editedPreviewUrl && !p.useOriginal ? p.editedPreviewUrl : p.previewUrl)!} alt={p.fileName} className="h-full w-full object-cover" loading="lazy" />
                      : p.kind === "video" ? <Film className="h-10 w-10 text-muted-foreground" /> : <ImageOff className="h-8 w-8 text-muted-foreground" />}
                </div>
                <div className="space-y-1 p-2">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={p.status === "in_use" ? "default" : "secondary"} className="text-[10px]">{PHOTO_STATUS_LABELS[p.status as PhotoStatus]}</Badge>
                    {p.editedKey && <Badge variant="outline" className="text-[10px]">Edited</Badge>}
                    {p.hasPeople && !p.personOk && <Badge variant="outline" className="text-[10px] text-amber-700">Person's OK needed</Badge>}
                  </div>
                  <p className="truncate text-xs">{p.spotName || (p.spotType ? SPOT_TYPE_LABELS[p.spotType as SpotType] : p.fileName)}</p>
                  {p.kind === "video" && <p className={`text-[10px] ${p.retention === "held" || p.retention === "heads_up" ? "text-amber-700" : "text-muted-foreground"}`}>{retentionText(p)}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </CardContent>
      {open && <PhotoDialog key={open.id + open.updatedAt} clientId={clientId} photo={open} onClose={() => setOpenId(null)} onChanged={refresh} connected={!!data?.connected} />}
    </Card>
  );
}

function PhotoDialog({ clientId, photo, onClose, onChanged, connected }: { clientId: string; photo: PhotoRow; onClose: () => void; onChanged: () => void; connected: boolean }) {
  const { toast } = useToast();
  const [f, setF] = useState({
    status: photo.status as PhotoStatus, useOriginal: photo.useOriginal, answerNote: photo.answerNote ?? "",
    spotType: (photo.spotType ?? "") as SpotType | "", spotName: photo.spotName ?? "", usedOn: ((photo.usedOn as UsedOn[] | null) ?? []),
    source: photo.source as "owner_took" | "existing", sourceOk: photo.sourceOk, hasPeople: photo.hasPeople,
    personOk: photo.personOk, personApproved: photo.personApproved, note: photo.note ?? "", sentBy: photo.sentBy as "seann" | "owner",
  });
  const [editProgress, setEditProgress] = useState<number | null>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<typeof f>) => setF(prev => ({ ...prev, ...patch }));
  const base = `/api/clients/${clientId}/photos/${photo.id}`;
  const fail = (err: unknown) => toast({ title: "Not saved", description: errorText(err), variant: "destructive" });

  const save = useMutation({
    mutationFn: async (over: Partial<typeof f> = {}) => {
      const v = { ...f, ...over };
      await apiRequest("PATCH", base, {
        status: v.status, useOriginal: v.useOriginal, answerNote: v.answerNote.trim() || null,
        spotType: v.spotType || null, spotName: v.spotName.trim() || null, usedOn: v.usedOn,
        source: v.source, sourceOk: v.sourceOk, hasPeople: v.hasPeople, personOk: v.personOk,
        personApproved: v.personApproved, note: v.note.trim() || null, sentBy: v.sentBy,
      });
    },
    onSuccess: () => { toast({ title: "Saved" }); onChanged(); },
    onError: fail,
  });
  const keepLonger = useMutation({ mutationFn: () => apiRequest("POST", `${base}/keep-longer`), onSuccess: () => { toast({ title: "Kept 30 more days" }); onChanged(); }, onError: fail });
  const del = useMutation({
    mutationFn: (keepLine: boolean) => apiRequest("DELETE", `${base}${keepLine ? "?keepLine=1" : ""}`),
    onSuccess: () => { toast({ title: "Deleted" }); onChanged(); onClose(); },
    onError: fail,
  });

  async function addEdited(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    const { ok, refused } = checkFiles([file]);
    if (!ok.length) { toast({ title: "Not added", description: refused.join("\n"), variant: "destructive" }); return; }
    const form = new FormData();
    form.append("file", file, file.name);
    setEditProgress(0);
    try {
      await uploadWithProgress(`${base}/edited`, form, setEditProgress);
      toast({ title: "Cleaned-up version added", description: "It now needs the owner's OK (and the person's, if someone is in it)." });
    } catch (err) {
      fail(err);
    } finally {
      setEditProgress(null);
      if (editInput.current) editInput.current.value = "";
      onChanged();
    }
  }

  const gone = !!photo.fileDeletedAt;
  const preview = (which: "original" | "edited") => {
    const url = which === "edited" ? photo.editedPreviewUrl : photo.previewUrl;
    if (gone) return <div className="flex aspect-square items-center justify-center rounded bg-muted text-xs text-muted-foreground">File deleted</div>;
    if (photo.kind === "video") return <video controls preload="metadata" className="aspect-square w-full rounded bg-black" src={fileUrl(clientId, photo, which)} />;
    return url
      ? <a href={fileUrl(clientId, photo, which)} target="_blank" rel="noreferrer"><img src={url} alt={which} className="aspect-square w-full rounded object-contain bg-muted" /></a>
      : <div className="flex aspect-square items-center justify-center rounded bg-muted text-xs text-muted-foreground">No preview (open it full size)</div>;
  };
  const links = (which: "original" | "edited") => !gone && (
    <div className="flex gap-1">
      <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs"><a href={fileUrl(clientId, photo, which)} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-3 w-3" />Full size</a></Button>
      <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs"><a href={fileUrl(clientId, photo, which, true)}><Download className="mr-1 h-3 w-3" />Download</a></Button>
    </div>
  );
  const blockers = statusBlockers({ ...photo, ...f }, f.status); // the same rules the server checks on Save
  const toggleUsed = (u: UsedOn, on: boolean) => set({ usedOn: on ? [...f.usedOn, u] : f.usedOn.filter(x => x !== u) });

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="truncate">{photo.fileName}</DialogTitle>
          <DialogDescription>
            {photo.kind === "video" ? "Video" : "Photo"} · {Math.max(1, Math.round(photo.sizeBytes / 1024 / 1024))} MB · added {day(photo.createdAt)} · sent by {photo.sentBy === "owner" ? "the owner" : "you"}
            {photo.kind === "video" && <> · {retentionText(photo)}</>}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div><p className="mb-1 text-xs font-medium">Original {photo.useOriginal && <Badge className="ml-1 text-[10px]">Chosen</Badge>}</p>{preview("original")}{links("original")}</div>
          <div>
            <p className="mb-1 text-xs font-medium">Cleaned-up version</p>
            {photo.editedKey ? <>{preview("edited")}{links("edited")}</> : <div className="flex aspect-square items-center justify-center rounded border border-dashed text-xs text-muted-foreground">None yet</div>}
            {!gone && connected && (
              <>
                <input ref={editInput} type="file" accept={photo.kind === "video" ? "video/*" : "image/*"} className="hidden" onChange={e => addEdited(e.target.files)} />
                <Button size="sm" variant="outline" className="mt-1" disabled={editProgress != null} onClick={() => editInput.current?.click()} data-testid="button-add-edited">
                  <Upload className="mr-1 h-4 w-4" />{photo.editedKey ? "Replace the cleaned-up version" : "Add the cleaned-up version"}
                </Button>
                {editProgress != null && <Progress className="mt-1" value={editProgress} />}
              </>
            )}
          </div>
        </div>
        <p className="rounded bg-muted/50 p-2 text-xs text-muted-foreground"><b>Honesty rule:</b> {HONESTY_RULE}</p>

        {f.status === "waiting_ok" && (
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-sm font-medium">The owner's answer{f.hasPeople ? " (and the person in it: their answer wins)" : ""}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { set({ status: "approved", useOriginal: false }); save.mutate({ status: "approved", useOriginal: false }); }}>Approve</Button>
              <Button size="sm" variant="outline" onClick={() => { set({ status: "try_again" }); save.mutate({ status: "try_again" }); }}>Try again</Button>
              <Button size="sm" variant="outline" onClick={() => { set({ status: "approved", useOriginal: true }); save.mutate({ status: "approved", useOriginal: true }); }}>Use my original</Button>
            </div>
            <Input className="h-8" placeholder='Their note for "Try again", e.g. "less bright" or "keep the sign"' value={f.answerNote} onChange={e => set({ answerNote: e.target.value })} />
          </div>
        )}
        {f.status === "try_again" && f.answerNote && <p className="text-sm">Owner asked: "{f.answerNote}"</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-medium">Status</span>
            <Select value={f.status} onValueChange={v => set({ status: v as PhotoStatus })}>
              <SelectTrigger className="h-8" data-testid="select-photo-status"><SelectValue /></SelectTrigger>
              <SelectContent>{(Object.keys(PHOTO_STATUS_LABELS) as PhotoStatus[]).map(s => <SelectItem key={s} value={s}>{PHOTO_STATUS_LABELS[s]}</SelectItem>)}</SelectContent>
            </Select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">Sent by</span>
            <Select value={f.sentBy} onValueChange={v => set({ sentBy: v as "seann" | "owner" })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="seann">Me</SelectItem><SelectItem value="owner">The owner</SelectItem></SelectContent>
            </Select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">Where it goes</span>
            <Select value={f.spotType || "none"} onValueChange={v => set({ spotType: v === "none" ? "" : v as SpotType })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not decided</SelectItem>
                {(Object.keys(SPOT_TYPE_LABELS) as SpotType[]).map(s => <SelectItem key={s} value={s}>{SPOT_TYPE_LABELS[s]}</SelectItem>)}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-medium">{f.spotType === "menu_item" ? "Dish" : f.spotType === "spot" ? "Spot name" : "Name or label"}</span>
            <Input className="h-8" list="photo-spots" placeholder={f.spotType === "menu_item" ? "e.g. Chicken parm hero" : "e.g. Come see us, Team: Dana"} value={f.spotName} onChange={e => set({ spotName: e.target.value })} />
            <datalist id="photo-spots">{COMMON_SPOTS.map(s => <option key={s} value={s} />)}</datalist>
          </label>
        </div>

        <div className="space-y-1 text-sm">
          <span className="font-medium">Used on</span>
          <div className="flex flex-wrap gap-4">
            {(Object.keys(USED_ON_LABELS) as UsedOn[]).map(u => (
              <label key={u} className="flex items-center gap-2"><Checkbox checked={f.usedOn.includes(u)} onCheckedChange={c => toggleUsed(u, !!c)} />{USED_ON_LABELS[u]}</label>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-md border p-3 text-sm">
            <span className="font-medium">Where it came from</span>
            <Select value={f.source} onValueChange={v => set({ source: v as "owner_took" | "existing" })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="owner_took">The owner (or we) took it</SelectItem><SelectItem value="existing">Their old menu, website or social</SelectItem></SelectContent>
            </Select>
            {f.source === "existing" && <label className="flex items-center gap-2"><Checkbox checked={f.sourceOk} onCheckedChange={c => set({ sourceOk: !!c })} />The owner gave written OK to use it</label>}
            <p className="text-xs text-muted-foreground">{SOURCE_RULE}</p>
          </div>
          <div className="space-y-2 rounded-md border p-3 text-sm">
            <span className="font-medium">People in it?</span>
            <Select value={f.hasPeople == null ? "unknown" : f.hasPeople ? "yes" : "no"} onValueChange={v => set({ hasPeople: v === "unknown" ? null : v === "yes" })}>
              <SelectTrigger className="h-8" data-testid="select-has-people"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="unknown">Not checked</SelectItem><SelectItem value="no">No</SelectItem><SelectItem value="yes">Yes</SelectItem></SelectContent>
            </Select>
            {f.hasPeople && (
              <>
                <label className="flex items-center gap-2"><Checkbox checked={f.personOk} onCheckedChange={c => set({ personOk: !!c })} />The person in it said OK to be on the website</label>
                {photo.editedKey && <label className="flex items-center gap-2"><Checkbox checked={f.personApproved} onCheckedChange={c => set({ personApproved: !!c })} />The person in it approved the edited version</label>}
                <p className="text-xs text-amber-800">{LIGHT_TOUCH_RULE}</p>
              </>
            )}
          </div>
        </div>

        <Textarea placeholder="Caption or note" value={f.note} onChange={e => set({ note: e.target.value })} rows={2} />

        {blockers.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-800" data-testid="text-photo-blockers">
            {blockers.map(b => <li key={b}>{b}</li>)}
          </ul>
        )}

        {photo.kind === "video" && !gone && (photo.retention === "held" || photo.retention === "heads_up") && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <span className="w-full">{photo.retention === "held" ? "This video is 90 days old and hasn't been used yet." : `This video deletes around ${day(photo.keepUntil!)} unless you use it.`}</span>
            <Button size="sm" variant="outline" onClick={() => { set({ status: "in_use" }); save.mutate({ status: "in_use" }); }}>Use it (mark In use)</Button>
            <Button size="sm" variant="outline" onClick={() => { set({ status: "not_using" }); save.mutate({ status: "not_using" }); }}>Not using</Button>
            <Button size="sm" variant="outline" onClick={() => keepLonger.mutate()}>Keep 30 more days</Button>
            <Button size="sm" variant="outline" onClick={() => { if (confirm("Delete this video's file now? Its line stays; the file can't be brought back.")) del.mutate(true); }}>Delete now</Button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button onClick={() => save.mutate({})} disabled={save.isPending} data-testid="button-save-photo">Save</Button>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <span className="flex-1" />
          <Button variant="ghost" className="text-destructive" disabled={del.isPending}
            onClick={() => { if (confirm(`Delete ${photo.fileName}${photo.editedKey ? " and its cleaned-up version" : ""} for good? This can't be undone.`)) del.mutate(false); }}>
            <Trash2 className="mr-1 h-4 w-4" />Delete
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
