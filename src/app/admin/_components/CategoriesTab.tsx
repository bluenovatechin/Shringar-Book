"use client";

import { useEffect, useState } from "react";
import { Plus, Edit3, EyeOff, Eye } from "lucide-react";
import { api, errMsg, Btn, Card, Input, Modal, Textarea } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface Category {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  _count: { services: number };
}

/** Service categories artists file their services under (Bridal makeup, Mehndi...). */
export default function CategoriesTab({ ctx }: { ctx: AdminCtx }) {
  const { showToast } = ctx;
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ categories: Category[] }>("/api/admin/categories");
      if (cancelled) return;
      if (r.ok && r.data) setCategories(r.data.categories);
      else { showToast(errMsg(r, "Could not load categories")); setCategories((c) => c ?? []); }
    })();
    return () => { cancelled = true; };
  }, [version, showToast]);

  async function toggle(c: Category) {
    const r = await api("/api/admin/categories", "PATCH", { categoryId: c.id, isActive: !c.isActive });
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    showToast(c.isActive ? `"${c.name}" hidden` : `"${c.name}" shown again`);
    reload();
  }

  const shown = categories?.filter((c) => c.isActive).length ?? 0;

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">
          {categories ? `${shown} shown to artists${categories.length > shown ? `, ${categories.length - shown} hidden` : ""}. ` : ""}
          Hiding a category keeps the services already filed under it.
        </p>
        <Btn size="sm" onClick={() => setEditing("new")}><Plus className="h-3.5 w-3.5" /> Add category</Btn>
      </div>

      {categories === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : categories.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-400">No categories yet. Add the first one, for example &quot;Bridal makeup&quot;.</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className={`font-semibold ${c.isActive ? "text-stone-900" : "text-stone-400 line-through decoration-stone-300"}`}>
                  {c.name}
                  {!c.isActive && <span className="ml-2 text-xs font-medium no-underline text-stone-500">Hidden</span>}
                </p>
                <p className="mt-0.5 text-xs text-stone-500">
                  {c._count.services} service{c._count.services === 1 ? "" : "s"}{c.description ? ` · ${c.description}` : ""}
                </p>
              </div>
              <span className="flex gap-2">
                <Btn size="sm" variant="ghost" onClick={() => toggle(c)}>
                  {c.isActive ? <><EyeOff className="h-3.5 w-3.5" /> Hide</> : <><Eye className="h-3.5 w-3.5" /> Show</>}
                </Btn>
                <Btn size="sm" variant="ghost" onClick={() => setEditing(c)}><Edit3 className="h-3.5 w-3.5" /> Edit</Btn>
              </span>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <CategoryForm
          category={editing === "new" ? null : editing}
          ctx={ctx}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </Card>
  );
}

function CategoryForm({ category, ctx, onClose, onSaved }: { category: Category | null; ctx: AdminCtx; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const r = category
      ? await api("/api/admin/categories", "PATCH", { categoryId: category.id, name: name.trim(), description: description.trim() || null })
      : await api("/api/admin/categories", "POST", { name: name.trim(), description: description.trim() || undefined });
    setBusy(false);
    if (!r.ok) { ctx.showToast(errMsg(r, "Could not save")); return; }
    ctx.showToast(category ? "Category updated" : "Category added");
    onSaved();
  }

  return (
    <Modal onClose={onClose} label={category ? `Edit ${category.name}` : "Add category"}>
      <p className="mb-4 text-base font-bold text-stone-900">{category ? "Edit category" : "Add category"}</p>
      <form onSubmit={save} className="space-y-3.5">
        <Input label="Name *" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bridal makeup" />
        <Textarea label="Description" maxLength={500} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional. Helps artists pick the right one." />
        {category && category._count.services > 0 && (
          <p className="text-xs text-stone-500">Renaming changes it for all {category._count.services} services filed under it.</p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || !name.trim()}>{busy ? "Saving…" : category ? "Save changes" : "Add category"}</Btn>
        </div>
      </form>
    </Modal>
  );
}
