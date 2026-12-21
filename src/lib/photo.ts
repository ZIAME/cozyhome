/**
 * Getting a picked photo ready to keep. Every photo is checked by decoding it here, so the app never
 * stores a file the browser can't draw (it used to, which showed as an empty frame).
 * - HEIC/HEIF (what many Android and all iPhone cameras save) is turned into JPEG first. The converter
 *   is big, so it only loads when such a photo is picked.
 * - Big photos are kept to 1600px on the long side, as JPEG.
 */
const KEEP = /^image\/(jpeg|png|webp|gif)$/;
const MAX = 1600;

export class PhotoError extends Error {}

export const isHeic = (f: Blob & { name?: string }) =>
  /^image\/hei[cf](-sequence)?$/i.test(f.type) || /\.hei[cf]$/i.test(f.name ?? "");

/** HEIC files say so in their first bytes, even when the browser gives them no type or name. */
export async function sniffHeic(b: Blob): Promise<boolean> {
  try {
    const h = new Uint8Array(await b.slice(0, 12).arrayBuffer());
    const tag = String.fromCharCode(...h.slice(4, 12));
    return tag.startsWith("ftyp") && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(tag.slice(4));
  } catch { return false; }
}

type Pic = { w: number; h: number; draw: (c: CanvasRenderingContext2D, w: number, h: number) => void; done: () => void };

async function decode(b: Blob): Promise<Pic | null> {
  try {
    const bmp = await createImageBitmap(b);
    return { w: bmp.width, h: bmp.height, draw: (c, w, h) => c.drawImage(bmp, 0, 0, w, h), done: () => bmp.close() };
  } catch { /* try an <img> next */ }
  const url = URL.createObjectURL(b);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    if (!im.naturalWidth) throw new Error("empty");
    return { w: im.naturalWidth, h: im.naturalHeight, draw: (c, w, h) => c.drawImage(im, 0, 0, w, h), done: () => URL.revokeObjectURL(url) };
  } catch { URL.revokeObjectURL(url); return null; }
}

async function fromHeic(f: Blob): Promise<Blob> {
  const { default: heic2any } = await import("heic2any");
  const out = await heic2any({ blob: f, toType: "image/jpeg", quality: 0.85 });
  return Array.isArray(out) ? out[0] : out;
}

/** A photo the app can always show, and its height ÷ width. Throws PhotoError if it can't be read. */
export async function preparePhoto(file: Blob & { name?: string }): Promise<{ blob: Blob; a: number }> {
  let src: Blob = file;
  let pic = await decode(src);
  const heic = isHeic(file) || (!pic && await sniffHeic(file));
  if (!pic && heic) {
    try { src = await fromHeic(file); pic = await decode(src); } catch { pic = null; }
  }
  if (!pic) throw new PhotoError(heic
    ? "This HEIC photo couldn't be opened. Try a JPEG, or a screenshot of it."
    : "That photo couldn't be opened. Try a JPEG or PNG.");
  const a = pic.h / pic.w, k = Math.min(1, MAX / Math.max(pic.w, pic.h));
  if (k === 1 && KEEP.test(src.type) && src.size < 900_000) { pic.done(); return { blob: src, a }; }
  try {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(pic.w * k)); c.height = Math.max(1, Math.round(pic.h * k));
    pic.draw(c.getContext("2d")!, c.width, c.height);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, "image/jpeg", 0.85));
    if (blob && blob.size) return { blob, a };
  } finally { pic.done(); }
  if (KEEP.test(src.type)) return { blob: src, a };
  throw new PhotoError("That photo couldn't be opened. Try a JPEG or PNG.");
}
