// Step 7e: client photos and videos (docs/STEP-7E-PLAN.md, docs/PHOTOS-AND-VIDEO.md). Files go to the private
// R2 bucket (server/r2.ts); signed-in users see them only through short-lived private links.
import type { Express, RequestHandler } from "express";
import busboy from "busboy";
import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import sharp from "sharp";
import { Transform } from "node:stream";
import { db } from "./db";
import { clientPhotos, clients, type ClientPhoto } from "@shared/schema";
import {
  KEEP_MORE_DAYS, MAX_FILES_PER_UPLOAD, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, PHOTO_STATUS_LABELS, USED_ON_LABELS,
  keepUntilFor, kindForType, photoCounts, statusBlockers, storageKey, videoJobDone, videoRetention,
  type PhotoKind, type PhotoStatus, type UsedOn,
} from "@shared/clientPhotos";
import { redactCodes } from "@shared/redactCodes";
import { deleteKey, photoStore, photoStoreMissing, putBuffer, putStream, viewUrl } from "./r2";
import { loadClient, scopeFor } from "./clients";
import { logTimeline } from "./timeline";

const DAY = 86_400_000;
const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;

async function makePreview(bytes: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(bytes).rotate().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
  } catch {
    return null; // e.g. HEIC from a computer: no preview, the full file still opens
  }
}

async function photoOut(p: ClientPhoto) {
  const live = !p.fileDeletedAt;
  return {
    ...p,
    previewUrl: live && p.previewKey ? await viewUrl(p.previewKey, 3600) : null,
    editedPreviewUrl: live && p.editedPreviewKey ? await viewUrl(p.editedPreviewKey, 3600) : null,
    retention: videoRetention(p),
    blockers: { approved: statusBlockers(p, "approved"), in_use: statusBlockers(p, "in_use") },
  };
}

interface Saved { id: string; kind: PhotoKind; name: string }
interface Refused { name: string; reason: string }

/** Reads a multipart upload; each file goes straight to the bucket (videos streamed in parts). */
function receiveFiles(req: any, onFile: (f: { name: string; type: string; kind: PhotoKind; stream: NodeJS.ReadableStream }, fields: Record<string, string>) => Promise<Saved | Refused>, maxFiles: number) {
  return new Promise<{ fields: Record<string, string>; results: Array<Saved | Refused> }>((resolve, reject) => {
    let bb: busboy.Busboy;
    try {
      bb = busboy({ headers: req.headers, limits: { files: maxFiles, fileSize: MAX_VIDEO_BYTES, fields: 20 } });
    } catch (err) {
      return reject(err);
    }
    const fields: Record<string, string> = {};
    const jobs: Promise<Saved | Refused>[] = [];
    bb.on("field", (k, v) => { fields[k] = v.slice(0, 500); });
    bb.on("file", (_field, stream, info) => {
      const name = (info.filename || "file").slice(0, 200);
      const kind = kindForType(info.mimeType);
      if (!kind) {
        stream.resume();
        jobs.push(Promise.resolve({ name, reason: "Not a photo or video file" }));
        return;
      }
      jobs.push(onFile({ name, type: info.mimeType.toLowerCase(), kind, stream }, fields).catch(err => ({ name, reason: String(err?.message ?? err) })));
    });
    bb.on("filesLimit", () => { /* extra files are skipped by busboy */ });
    bb.on("error", reject);
    bb.on("close", () => { Promise.all(jobs).then(results => resolve({ fields, results }), reject); });
    req.pipe(bb);
  });
}

/** Saves one file (photo: buffered + preview; video: streamed). Too-big files are removed again. */
async function storeFile(clientId: string, photoId: string, part: "original" | "edited", f: { name: string; type: string; kind: PhotoKind; stream: NodeJS.ReadableStream }) {
  const key = storageKey(clientId, photoId, part, f.name);
  let size = 0;
  let truncated = false;
  f.stream.on("limit", () => { truncated = true; });
  let previewKey: string | null = null;
  if (f.kind === "photo") {
    const chunks: Buffer[] = [];
    for await (const c of f.stream as AsyncIterable<Buffer>) {
      size += c.length;
      if (size <= MAX_PHOTO_BYTES) chunks.push(c);
    }
    if (size > MAX_PHOTO_BYTES) throw new Error(`Too big (${mb(size)}); photos can be up to ${mb(MAX_PHOTO_BYTES)}`);
    const bytes = Buffer.concat(chunks);
    await putBuffer(key, bytes, f.type);
    const preview = await makePreview(bytes);
    if (preview) {
      previewKey = storageKey(clientId, photoId, part === "edited" ? "edited-preview" : "preview", f.name);
      await putBuffer(previewKey, preview, "image/webp");
    }
  } else {
    const counter = new Transform({ transform(chunk: Buffer, _enc, done) { size += chunk.length; done(null, chunk); } });
    (f.stream as any).pipe(counter);
    await putStream(key, counter, f.type);
    if (truncated || size > MAX_VIDEO_BYTES) {
      await deleteKey(key).catch(() => {});
      throw new Error(`Too big; videos can be up to ${mb(MAX_VIDEO_BYTES)}`);
    }
  }
  return { key, previewKey, size };
}

const patchSchema = z.object({
  status: z.enum(["received", "cleaned_up", "waiting_ok", "try_again", "approved", "in_use", "not_using"]).optional(),
  useOriginal: z.boolean().optional(),
  answerNote: z.string().max(1000).nullable().optional(),
  spotType: z.enum(["spot", "gallery", "before_after", "menu_item"]).nullable().optional(),
  spotName: z.string().trim().max(200).nullable().optional(),
  usedOn: z.array(z.enum(["website", "google", "social", "other"])).max(4).optional(),
  source: z.enum(["owner_took", "existing"]).optional(),
  sourceOk: z.boolean().optional(),
  hasPeople: z.boolean().nullable().optional(),
  personOk: z.boolean().optional(),
  personApproved: z.boolean().optional(),
  note: z.string().max(2000).nullable().optional(),
  sentBy: z.enum(["seann", "owner"]).optional(),
});

async function loadPhoto(req: any) {
  const client = await loadClient(req.params.id, await scopeFor(req));
  if (!client) return { client: null, photo: null };
  const [photo] = await db.select().from(clientPhotos).where(and(eq(clientPhotos.id, req.params.photoId), eq(clientPhotos.clientId, client.id)));
  return { client, photo: photo ?? null };
}

const label = (p: Pick<ClientPhoto, "kind" | "fileName">) => `${p.kind === "video" ? "Video" : "Photo"} ${p.fileName}`;

/** Removes every stored file of a photo (the row is handled by the caller). */
async function removeFiles(p: ClientPhoto) {
  for (const k of [p.storageKey, p.previewKey, p.editedKey, p.editedPreviewKey]) await deleteKey(k);
}

/** Daily: videos past their date whose job is done lose their file (the line stays). Unused ones are only held. */
export async function runVideoCleanup(now = new Date()): Promise<number> {
  if (!photoStore()) return 0;
  const due = await db.select().from(clientPhotos).where(and(eq(clientPhotos.kind, "video"), isNull(clientPhotos.fileDeletedAt), lte(clientPhotos.keepUntil, now)));
  let done = 0;
  for (const v of due) {
    if (!videoJobDone(v.status)) continue; // held: Seann decides (warning on the client page and the Clients list)
    try {
      await removeFiles(v);
      await db.update(clientPhotos).set({ fileDeletedAt: now, updatedAt: now }).where(eq(clientPhotos.id, v.id));
      await logTimeline({ clientId: v.clientId, kind: "photo", actor: "towngrid", text: `Video deleted after 90 days: ${v.fileName}` });
      done++;
    } catch (err) {
      console.error("[Photos] couldn't delete an old video:", err);
    }
  }
  if (done) console.log(`[Photos] ${done} old video(s) deleted after 90 days`);
  return done;
}

export function startVideoCleanup() {
  setTimeout(() => { runVideoCleanup().catch(err => console.error("[Photos] video check failed:", err)); }, 60_000);
  setInterval(() => { runVideoCleanup().catch(err => console.error("[Photos] video check failed:", err)); }, DAY);
}

export function registerClientPhotoRoutes(app: Express, isAuthenticated: RequestHandler) {
  app.get("/api/clients/:id/photos", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    const rows = await db.select().from(clientPhotos).where(eq(clientPhotos.clientId, client.id)).orderBy(desc(clientPhotos.createdAt));
    const connected = !!photoStore();
    res.json({
      connected,
      missing: connected ? [] : photoStoreMissing(),
      counts: photoCounts(rows),
      photos: connected ? await Promise.all(rows.map(photoOut)) : rows.map(p => ({ ...p, previewUrl: null, editedPreviewUrl: null, retention: videoRetention(p), blockers: { approved: [], in_use: [] } })),
    });
  });

  // Video warnings for the Clients list: held (90+ days, not used) and heads-up (within 7 days).
  app.get("/api/client-photo-warnings", isAuthenticated, async (req: any, res) => {
    const scope = await scopeFor(req);
    const rows = await db.select({ p: clientPhotos, userId: clients.userId }).from(clientPhotos)
      .innerJoin(clients, eq(clients.id, clientPhotos.clientId))
      .where(and(eq(clientPhotos.kind, "video"), isNull(clientPhotos.fileDeletedAt)));
    const out: Record<string, { held: number; headsUp: number }> = {};
    for (const { p, userId } of rows) {
      if (!scope.admin && userId !== scope.userId) continue;
      const r = videoRetention(p);
      if (r !== "held" && r !== "heads_up") continue;
      out[p.clientId] ??= { held: 0, headsUp: 0 };
      if (r === "held") out[p.clientId].held++; else out[p.clientId].headsUp++;
    }
    res.json(out);
  });

  app.post("/api/clients/:id/photos", isAuthenticated, async (req: any, res) => {
    const client = await loadClient(req.params.id, await scopeFor(req));
    if (!client) return res.status(404).json({ message: "Client not found" });
    if (!photoStore()) return res.status(503).json({ message: "Photo storage isn't connected yet." });
    const userId = req.user.claims.sub as string;
    try {
      const { results } = await receiveFiles(req, async (f, fieldsSeen) => {
        const id = crypto.randomUUID();
        const stored = await storeFile(client.id, id, "original", f);
        const now = new Date();
        await db.insert(clientPhotos).values({
          id, clientId: client.id, kind: f.kind, fileName: f.name, contentType: f.type, sizeBytes: stored.size,
          storageKey: stored.key, previewKey: stored.previewKey,
          sentBy: fieldsSeen.sentBy === "owner" ? "owner" : "seann",
          keepUntil: f.kind === "video" ? keepUntilFor(now) : null,
          createdBy: userId, createdAt: now, updatedAt: now,
        });
        return { id, kind: f.kind, name: f.name };
      }, MAX_FILES_PER_UPLOAD);
      const saved = results.filter((r): r is Saved => "id" in r);
      const refused = results.filter((r): r is Refused => "reason" in r);
      if (saved.length) {
        const photos = saved.filter(s => s.kind === "photo").length;
        const videos = saved.length - photos;
        const parts = [photos ? `${photos} photo${photos === 1 ? "" : "s"}` : "", videos ? `${videos} video${videos === 1 ? "" : "s"}` : ""].filter(Boolean);
        await logTimeline({ clientId: client.id, kind: "photo", actor: "seann", text: `${parts.join(" and ")} added` });
      }
      res.json({ saved: saved.length, refused });
    } catch (err: any) {
      console.error("[Photos] upload failed:", err);
      res.status(400).json({ message: err?.message ?? "Upload failed" });
    }
  });

  // The cleaned-up version, kept next to the original (one at a time; a new one replaces the last).
  app.post("/api/clients/:id/photos/:photoId/edited", isAuthenticated, async (req: any, res) => {
    const { client, photo } = await loadPhoto(req);
    if (!client || !photo) return res.status(404).json({ message: "Photo not found" });
    if (!photoStore()) return res.status(503).json({ message: "Photo storage isn't connected yet." });
    if (photo.fileDeletedAt) return res.status(400).json({ message: "This file was already deleted." });
    try {
      let stored: { key: string; previewKey: string | null; type: string } | null = null;
      const { results } = await receiveFiles(req, async f => {
        if (f.kind !== photo.kind) {
          f.stream.resume();
          return { name: f.name, reason: `The cleaned-up version must also be a ${photo.kind}` };
        }
        const s = await storeFile(client.id, photo.id, "edited", f);
        stored = { key: s.key, previewKey: s.previewKey, type: f.type };
        return { id: photo.id, kind: f.kind, name: f.name };
      }, 1);
      const refused = results.find((r): r is Refused => "reason" in r);
      if (!stored) return res.status(400).json({ message: refused?.reason ?? "No file received" });
      const s = stored as { key: string; previewKey: string | null; type: string };
      await deleteKey(photo.editedKey).catch(() => {});
      await deleteKey(photo.editedPreviewKey).catch(() => {});
      const status: PhotoStatus = ["received", "try_again", "cleaned_up"].includes(photo.status) ? "cleaned_up" : (photo.status as PhotoStatus);
      await db.update(clientPhotos).set({
        editedKey: s.key, editedPreviewKey: s.previewKey, editedContentType: s.type,
        status: status === "approved" || status === "in_use" ? "waiting_ok" : status, // a new edit needs a new OK
        useOriginal: false, personApproved: false, updatedAt: new Date(),
      }).where(eq(clientPhotos.id, photo.id));
      await logTimeline({ clientId: client.id, kind: "photo", actor: "seann", text: `Cleaned-up version added: ${label(photo)}` });
      res.json({ ok: true });
    } catch (err: any) {
      console.error("[Photos] edited upload failed:", err);
      res.status(400).json({ message: err?.message ?? "Upload failed" });
    }
  });

  // Opens the full file (or downloads it) through a private link that works for a short time.
  app.get("/api/clients/:id/photos/:photoId/file", isAuthenticated, async (req: any, res) => {
    const { photo } = await loadPhoto(req);
    if (!photo) return res.status(404).json({ message: "Photo not found" });
    if (!photoStore()) return res.status(503).json({ message: "Photo storage isn't connected yet." });
    if (photo.fileDeletedAt) return res.status(410).json({ message: "This file was deleted." });
    const edited = req.query.which === "edited";
    const key = edited ? photo.editedKey : photo.storageKey;
    if (!key) return res.status(404).json({ message: "No cleaned-up version yet" });
    const name = edited ? `cleaned-up-${photo.fileName}` : photo.fileName;
    res.redirect(302, await viewUrl(key, photo.kind === "video" ? 3600 : 600, req.query.download ? name : undefined));
  });

  app.patch("/api/clients/:id/photos/:photoId", isAuthenticated, async (req: any, res) => {
    const { client, photo } = await loadPhoto(req);
    if (!client || !photo) return res.status(404).json({ message: "Photo not found" });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Check the fields" });
    const b = parsed.data;
    const next = {
      ...photo, ...b,
      answerNote: b.answerNote !== undefined ? (b.answerNote ? redactCodes(b.answerNote) : null) : photo.answerNote,
      note: b.note !== undefined ? (b.note ? redactCodes(b.note) : null) : photo.note,
      usedOn: b.usedOn ?? photo.usedOn,
    };
    const blockers = statusBlockers(next);
    if (blockers.length) return res.status(400).json({ message: blockers.join(". "), blockers });
    await db.update(clientPhotos).set({
      status: next.status, useOriginal: next.useOriginal, answerNote: next.answerNote, spotType: next.spotType, spotName: next.spotName,
      usedOn: next.usedOn, source: next.source, sourceOk: next.sourceOk, hasPeople: next.hasPeople, personOk: next.personOk,
      personApproved: next.personApproved, note: next.note, sentBy: next.sentBy, updatedAt: new Date(),
    }).where(eq(clientPhotos.id, photo.id));
    if (b.status && b.status !== photo.status) {
      const where = next.status === "in_use" && Array.isArray(next.usedOn) && next.usedOn.length
        ? `: ${(next.usedOn as UsedOn[]).map(u => USED_ON_LABELS[u]).join(", ")}` : "";
      const original = next.status === "approved" && next.useOriginal ? " (their original)" : "";
      const note = next.status === "try_again" && next.answerNote ? ` ("${next.answerNote}")` : "";
      await logTimeline({
        clientId: client.id, kind: "photo", actor: "seann",
        text: `${label(photo)}: ${PHOTO_STATUS_LABELS[photo.status as PhotoStatus] ?? photo.status} → ${PHOTO_STATUS_LABELS[next.status as PhotoStatus]}${original}${where}${note}`,
      });
    }
    res.json({ ok: true });
  });

  // Video held at 90 days: keep it 30 more days.
  app.post("/api/clients/:id/photos/:photoId/keep-longer", isAuthenticated, async (req: any, res) => {
    const { client, photo } = await loadPhoto(req);
    if (!client || !photo || photo.kind !== "video") return res.status(404).json({ message: "Video not found" });
    const from = Math.max(Date.now(), photo.keepUntil ? new Date(photo.keepUntil).getTime() : 0);
    const keepUntil = new Date(from + KEEP_MORE_DAYS * DAY);
    await db.update(clientPhotos).set({ keepUntil, updatedAt: new Date() }).where(eq(clientPhotos.id, photo.id));
    await logTimeline({ clientId: client.id, kind: "photo", actor: "seann", text: `Video kept ${KEEP_MORE_DAYS} more days: ${photo.fileName}` });
    res.json({ ok: true, keepUntil });
  });

  // Delete: removes the files for good. keepLine=1 (videos, "Delete now") keeps the line, like the 90-day check.
  app.delete("/api/clients/:id/photos/:photoId", isAuthenticated, async (req: any, res) => {
    const { client, photo } = await loadPhoto(req);
    if (!client || !photo) return res.status(404).json({ message: "Photo not found" });
    if (!photo.fileDeletedAt) {
      if (!photoStore()) return res.status(503).json({ message: "Photo storage isn't connected yet." });
      await removeFiles(photo);
    }
    if (req.query.keepLine) {
      await db.update(clientPhotos).set({ fileDeletedAt: photo.fileDeletedAt ?? new Date(), updatedAt: new Date() }).where(eq(clientPhotos.id, photo.id));
    } else {
      await db.delete(clientPhotos).where(eq(clientPhotos.id, photo.id));
    }
    await logTimeline({ clientId: client.id, kind: "photo", actor: "seann", text: `${label(photo)} deleted` });
    res.json({ ok: true });
  });
}

