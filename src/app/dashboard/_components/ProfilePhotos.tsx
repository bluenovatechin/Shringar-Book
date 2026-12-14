"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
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

  return (
    <Card className="p-5">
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
