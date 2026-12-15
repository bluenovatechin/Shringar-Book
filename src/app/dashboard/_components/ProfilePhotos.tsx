"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Star, Trash2, X, ZoomIn } from "lucide-react";
import { authFetch } from "@/lib/session";
import { shrinkPhoto } from "@/lib/imageResize";
import { api, errMsg, Card } from "../_lib/ui";

interface Photo { id: string; url: string; isMain: boolean }

/**
 * Up to 3 profile photos, shown on the artist's public page so new clients can
 * see their work. Photos are shrunk on the phone before upload (≈300 KB).
 */
export default function ProfilePhotos({ showToast, onChanged }: { showToast: (m: string) => void; onChanged?: () => void }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [max, setMax] = useState(3);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null); // "upload" or a photo id
  const [version, setVersion] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const cropImgRef = useRef<HTMLImageElement>(null);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ photos: Photo[]; max: number }>("/api/photos");
      if (cancelled) return;
      if (r.ok && r.data) { setPhotos(r.data.photos); setMax(r.data.max); }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [version]);

  async function upload(file: File) {
    setBusy("upload");
    try {
      const small = await shrinkPhoto(file);
      const fd = new FormData();
      fd.append("file", small, small.type === "image/webp" ? "photo.webp" : "photo.jpg");
      const res = await authFetch("/api/photos", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok) { showToast(data?.error ?? "Could not upload the photo"); return; }
      showToast(`Photo added (${Math.round(small.size / 1024)} KB)`);
      reload();
      onChanged?.();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not upload the photo");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function saveCroppedLogo() {
    const img = cropImgRef.current;
    if (!img) return;
    setBusy("logo");
    try {
      const size = 400;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight) * cropZoom;
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (size - drawW) / 2 + cropOffset.x;
      const dy = (size - drawH) / 2 + cropOffset.y;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.9));
      if (!blob) return;
      const fd = new FormData();
      fd.append("file", blob, "logo.webp");
      const res = await authFetch("/api/photos", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok) { showToast(data?.error ?? "Could not upload logo"); return; }
      if (data?.photo?.id) {
        await api("/api/photos", "PATCH", { photoId: data.photo.id, action: "MAIN" });
      }
      showToast("Logo updated");
      setCropSrc(null);
      reload();
      onChanged?.();
    } catch {
      showToast("Could not crop & upload logo");
    } finally {
      setBusy(null);
      if (logoFileRef.current) logoFileRef.current.value = "";
    }
  }

  async function makeMain(p: Photo) {
    setBusy(p.id);
    const r = await api("/api/photos", "PATCH", { photoId: p.id, action: "MAIN" });
    setBusy(null);
    if (!r.ok) { showToast(errMsg(r, "Could not change the main photo")); return; }
    showToast("Main photo changed");
    reload();
    onChanged?.();
  }

  async function remove(p: Photo) {
    if (!confirm("Remove this photo from your profile?")) return;
    setBusy(p.id);
    const r = await api("/api/photos", "DELETE", { photoId: p.id });
    setBusy(null);
    if (!r.ok) { showToast(errMsg(r, "Could not remove the photo")); return; }
    showToast("Photo removed");
    reload();
    onChanged?.();
  }

  const slots = Math.max(0, max - photos.length);
  const mainPhoto = photos.find((p) => p.isMain) ?? photos[0];

  return (
    <Card className="p-5">
      {/* Logo / Profile Picture preview */}
      <div className="mb-5 flex items-center gap-3.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
        <button
          type="button"
          onClick={() => logoFileRef.current?.click()}
          className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#6b0f2b]/30 bg-white"
          title="Change logo"
        >
          {mainPhoto ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={mainPhoto.url} alt="Your logo" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-5 w-5 text-stone-400" />
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
            <Camera className="h-4 w-4 text-white" />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-stone-900">Your Logo &amp; Profile Picture</p>
          <p className="text-xs text-stone-500">
            Displayed at all places (public profile, enquiry link &amp; dashboard).
          </p>
          <button
            type="button"
            onClick={() => logoFileRef.current?.click()}
            className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#6b0f2b] hover:bg-stone-50"
          >
            <Camera className="h-3.5 w-3.5" />
            {mainPhoto ? "Change Logo" : "Upload Logo"}
          </button>
        </div>
      </div>

      <input
        ref={logoFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Choose logo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            setCropSrc(String(reader.result));
            setCropZoom(1);
            setCropOffset({ x: 0, y: 0 });
          };
          reader.readAsDataURL(f);
        }}
      />

      {cropSrc && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Crop logo">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-stone-900">Crop &amp; Position Logo</p>
              <button type="button" onClick={() => setCropSrc(null)} className="rounded-full p-1 text-stone-400 hover:bg-stone-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="relative mx-auto h-60 w-60 cursor-grab overflow-hidden rounded-full border-2 border-[#6b0f2b] bg-stone-100 active:cursor-grabbing touch-none"
              onPointerDown={(e) => {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                dragStart.current = { x: e.clientX, y: e.clientY, ox: cropOffset.x, oy: cropOffset.y };
              }}
              onPointerMove={(e) => {
                if (!dragStart.current) return;
                setCropOffset({
                  x: dragStart.current.ox + (e.clientX - dragStart.current.x),
                  y: dragStart.current.oy + (e.clientY - dragStart.current.y),
                });
              }}
              onPointerUp={() => { dragStart.current = null; }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={cropImgRef}
                src={cropSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  transform: `translate(${cropOffset.x}px, ${cropOffset.y}px) scale(${cropZoom})`,
                }}
                className="h-full w-full select-none object-cover"
              />
            </div>
            <div className="mt-4 flex items-center gap-2">
              <ZoomIn className="h-4 w-4 text-stone-400" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={cropZoom}
                onChange={(e) => setCropZoom(Number(e.target.value))}
                className="w-full accent-[#6b0f2b]"
                aria-label="Zoom"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setCropSrc(null)} className="rounded-lg px-3.5 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy === "logo"}
                onClick={saveCroppedLogo}
                className="rounded-lg bg-[#6b0f2b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4a081c] disabled:opacity-50"
              >
                {busy === "logo" ? "Saving..." : "Save Logo"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-sm font-bold text-stone-900">Profile photos</p>
        <span className="text-xs text-stone-500">{photos.length} of {max}</span>
      </div>
      <p className="mb-4 text-xs text-stone-500">Show your best work — new clients see these on your public profile. The ★ main photo is also your profile picture.</p>

      <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Choose a photo"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {loading
          ? [0, 1, 2].map((i) => <div key={i} className="aspect-square animate-pulse rounded-2xl bg-stone-200/80" />)
          : (
            <>
              {photos.map((p) => (
                <div key={p.id} className="relative aspect-square overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="Profile photo" className="h-full w-full object-cover" />
                  {p.isMain && (
                    <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-[#6b0f2b] px-2 py-0.5 text-[10px] font-bold text-white shadow"><Star className="h-3 w-3 fill-current" />Main</span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5">
                    {!p.isMain && (
                      <button onClick={() => makeMain(p)} disabled={!!busy} aria-label="Make this the main photo" title="Make main photo"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#6b0f2b] shadow disabled:opacity-50"><Star className="h-4 w-4" /></button>
                    )}
                    <button onClick={() => remove(p)} disabled={!!busy} aria-label="Remove photo" title="Remove photo"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-red-600 shadow disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  {busy === p.id && <div className="absolute inset-0 flex items-center justify-center bg-white/60"><Loader2 className="h-6 w-6 animate-spin text-[#6b0f2b]" /></div>}
                </div>
              ))}
              {Array.from({ length: slots }).map((_, i) => (
                <button key={`empty-${i}`} onClick={() => fileRef.current?.click()} disabled={!!busy}
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 bg-white text-xs font-semibold text-stone-500 transition hover:border-[#6b0f2b]/40 hover:text-[#6b0f2b] disabled:opacity-60">
                  {busy === "upload" && i === 0 ? <Loader2 className="h-6 w-6 animate-spin text-[#6b0f2b]" /> : <ImagePlus className="h-6 w-6" />}
                  {busy === "upload" && i === 0 ? "Uploading…" : "Add photo"}
                </button>
              ))}
            </>
          )}
      </div>
      <p className="mt-3 text-[11px] text-stone-400">JPG, PNG or WebP. Large phone photos are made smaller automatically (max 3 MB).</p>
    </Card>
  );
}
