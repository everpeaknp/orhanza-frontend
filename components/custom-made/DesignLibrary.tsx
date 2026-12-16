"use client";

import { GarmentThumbnail } from "./GarmentThumbnail";
import type { Gender } from "@/lib/custom-made";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { PIECE_TITLE, type GarmentTemplate } from "@/lib/garments";

type Props = {
  designs: GarmentTemplate[];
  gender: Gender;
  onTemplates: () => void;
  activeId: string;
  onAdd: () => void;
  onEdit: (design: GarmentTemplate) => void;
  onPreview: (design: GarmentTemplate) => void;
  onDelete: (design: GarmentTemplate) => Promise<void>;
};

function placement(design: GarmentTemplate) {
  return design.standalone ? "Standalone" : PIECE_TITLE[design.piece];
}

function designInfo(design: GarmentTemplate) {
  const updated = design.updatedAt && new Date(design.updatedAt).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return [placement(design), updated && `Updated ${updated}`].filter(Boolean).join(" · ");
}

export function DesignLibrary({ gender, onTemplates, designs, activeId, onAdd, onEdit, onPreview, onDelete }: Props) {
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<GarmentTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const search = query.toLowerCase().trim();
  const results = designs.filter(d => `${d.name} ${placement(d)}`.toLowerCase().includes(search));

  async function remove() {
    if (!pending || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await onDelete(pending);
      dialog.current?.close();
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this design. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section aria-labelledby="saved-designs-heading" className="mt-5">
      <div className="flex items-center justify-between gap-2">
        <h3 id="saved-designs-heading" className="text-lg font-medium">Saved designs</h3>
        <button type="button" onClick={onAdd} className="inline-flex min-h-11 cursor-pointer items-center gap-2 bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85">
          <Plus size={16} /> Add design
        </button>
      </div>
      <button type="button" onClick={onTemplates} className="mt-1 min-h-10 cursor-pointer text-sm underline underline-offset-4">Start from a product template</button>
      {designs.length ? (
        <label className="mt-4 flex h-11 items-center gap-2 border border-ink/20 px-3 focus-within:border-ink">
          <Search size={16} className="text-slate" />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)}
            aria-label="Search saved designs" placeholder="Search by name or garment" className="min-w-0 flex-1 text-sm outline-none" />
        </label>
      ) : (
        <p className="mt-4 text-sm leading-6 text-slate">Upload a photo or choose a product template to create your first design.</p>
      )}
      {designs.length > 0 && !results.length && (
        <p className="py-5 text-sm text-slate">No matching designs. <button type="button" className="cursor-pointer underline" onClick={() => setQuery("")}>Clear search</button></p>
      )}
      <ul className="mt-2 divide-y divide-ink/10">
        {results.map(d => (
          <li key={d.id} className="flex items-center gap-3 py-3">
            <button type="button" aria-label={`Preview ${d.name}`} onClick={() => onPreview(d)} className="shrink-0 cursor-pointer">
              <GarmentThumbnail template={d} gender={gender} alt="" className="h-24 w-20 bg-[#f6f6f6] object-contain" />
            </button>
            <div className="min-w-0 flex-1">
              <h4 className="break-words text-base font-medium">{d.name}</h4>
              <p className="mt-0.5 text-xs text-slate">{designInfo(d)}</p>
              {d.silhouette && <p className="mt-1 text-xs font-medium">{d.silhouette.listed ? "Listed in Custom Made" : "Studio only"}</p>}
              <div className="mt-1 flex flex-wrap items-center gap-x-4 text-sm [&>button]:inline-flex [&>button]:min-h-10 [&>button]:cursor-pointer [&>button]:items-center [&>button]:gap-1.5 [&>button:hover]:underline">
                <button type="button" onClick={() => onEdit(d)} className="font-medium"><Pencil size={14} />Edit</button>
                <button type="button" onClick={() => onPreview(d)} aria-pressed={activeId === d.id} className="text-slate aria-pressed:text-ink aria-pressed:underline"><Eye size={15} />Preview</button>
                <button type="button" aria-label={`Delete ${d.name}`} className="ml-auto text-[#993c31]"
                  onClick={() => { setError(""); setPending(d); dialog.current?.showModal(); }}>
                  <Trash2 size={14} />Delete
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <dialog ref={dialog} aria-labelledby="delete-design-title" aria-describedby="delete-design-info"
        onCancel={e => { if (deleting) e.preventDefault(); }} onClose={() => setPending(null)}
        className="fixed inset-0 m-auto w-[min(90vw,26rem)] bg-white p-6 text-ink shadow-xl backdrop:bg-black/45">
        <h3 id="delete-design-title" className="text-xl font-medium">Delete design?</h3>
        {pending && (
          <div className="my-4 flex items-center gap-3">
            <GarmentThumbnail template={pending} gender={gender} alt="" className="h-20 w-16 shrink-0 object-contain" />
            <p className="min-w-0 break-words font-medium">{pending.name}<span className="block text-sm font-normal text-slate">{designInfo(pending)}</span></p>
          </div>
        )}
        <p id="delete-design-info" className="text-sm text-slate">This permanently removes the design and its marked areas from the catalogue. Your fabrics will stay saved.</p>
        {error && <p role="alert" className="mt-3 text-sm text-[#993c31]">{error}</p>}
        <div className="mt-6 flex justify-end gap-3 text-sm">
          <button type="button" disabled={deleting} onClick={() => dialog.current?.close()} className="min-h-11 cursor-pointer border border-ink/25 px-4">Cancel</button>
          <button type="button" disabled={deleting} onClick={remove} className="min-h-11 cursor-pointer bg-[#993c31] px-4 font-medium text-white disabled:opacity-50">
            {deleting ? "Deleting…" : "Delete design"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
