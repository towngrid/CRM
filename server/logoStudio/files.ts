// Logo picture files (build step 3). Kept in the logo_files table until the CRM is connected to
// the private R2 bucket towngrid-logos (build step 6); concepts only store the keys, so moving them
// later changes nothing else.
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { logoFiles } from "@shared/schema";
import { extensionFor } from "./providers/http";
import type { ImageFile } from "./providers";

export async function putFile(key: string, file: ImageFile, jobId: string): Promise<string> {
  await db.insert(logoFiles).values({ key, jobId, mime: file.mime, size: file.bytes.length, data: file.bytes })
    .onConflictDoUpdate({ target: logoFiles.key, set: { mime: file.mime, size: file.bytes.length, data: file.bytes } });
  return key;
}

export async function getFile(key: string): Promise<ImageFile | null> {
  const [row] = await db.select({ mime: logoFiles.mime, data: logoFiles.data }).from(logoFiles).where(eq(logoFiles.key, key));
  return row ? { mime: row.mime, bytes: Buffer.from(row.data) } : null;
}

export function conceptKey(jobId: string, conceptId: string, name: string, mime: string): string {
  return `jobs/${jobId}/${conceptId}/${name}.${extensionFor(mime)}`;
}

/**
 * Any logo picture (SVG, PNG, JPEG, WEBP) as a square PNG on white, `size` pixels across.
 * Used for the picture shown in the CRM, for Claude's QA check, and as the reference for edits.
 */
export async function toPng(file: ImageFile, size: number): Promise<ImageFile> {
  const input = file.mime === "image/svg+xml" ? sharp(file.bytes, { density: 300 }) : sharp(file.bytes);
  const bytes = await input
    .resize(size, size, { fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
  return { bytes, mime: "image/png" };
}

/** The logo in one color (black on white), to check it still works that way (spec B5). */
export async function oneColor(png: ImageFile): Promise<ImageFile> {
  const bytes = await sharp(png.bytes).grayscale().threshold(200).png().toBuffer();
  return { bytes, mime: "image/png" };
}
