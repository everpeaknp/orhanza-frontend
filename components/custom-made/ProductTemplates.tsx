"use client";

import type { Gender } from "@/lib/custom-made";
import { GARMENTS, PIECE_TITLE, SUIT_STUDIO_SAMPLE, type GarmentTemplate, type ProductSilhouette, type Widths } from "@/lib/garments";
import { GarmentThumbnail } from "./GarmentThumbnail";

type CutProps = { gender: Gender; onGender: (gender: Gender) => void };

function CutPicker({ gender, onGender }: CutProps) {
  return (
    <div role="group" aria-label="Silhouette cut" className="mt-3 flex gap-5">
      {(["men", "women"] as const).map(cut => (
        <button key={cut} type="button" aria-pressed={cut === gender} onClick={() => onGender(cut)}
          className="min-h-10 cursor-pointer border-b-2 border-transparent text-sm text-slate hover:text-ink aria-pressed:border-ink aria-pressed:font-medium aria-pressed:text-ink">
          {cut === "men" ? "Menswear" : "Womenswear"}
        </button>
      ))}
    </div>
  );
}

export function ProductTemplates({ gender, onGender, activeId, onPreview, onEdit }: CutProps & {
  activeId: string;
  onPreview: (template: GarmentTemplate) => void;
  onEdit: (template: GarmentTemplate) => void;
}) {
  const active = GARMENTS.find(g => g.id === activeId) ?? GARMENTS.find(g => g.piece === "jacket")!;
  const action = "min-h-10 cursor-pointer text-sm text-slate hover:text-ink aria-pressed:font-medium aria-pressed:text-ink aria-pressed:underline underline-offset-4";
  return (
    <section aria-labelledby="template-heading" className="py-5">
      <h3 id="template-heading" className="text-xl font-medium">Product templates</h3>
      <p className="mt-1 text-sm leading-5 text-slate">Start with a style from Custom Made. Adjust the silhouette on a copy and keep the original available.</p>
      <CutPicker gender={gender} onGender={onGender} />
      <div role="group" aria-label="Product type" className="my-3 flex flex-wrap justify-between border-y border-ink/10">
        {(["jacket", "waistcoat", "trousers", "shirt"] as const).map(piece => (
          <button key={piece} type="button" aria-pressed={active.piece === piece} className={action}
            onClick={() => onPreview(GARMENTS.find(g => g.piece === piece)!)}>
            {PIECE_TITLE[piece]}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Source product" className="grid grid-cols-3 gap-2">
        {GARMENTS.filter(g => g.piece === active.piece).map(g => (
          <button key={g.id} type="button" aria-pressed={active.id === g.id} onClick={() => onPreview(g)}
            className="group flex min-w-0 cursor-pointer flex-col items-center gap-2 border-b-2 border-transparent py-2 text-sm text-slate hover:text-ink aria-pressed:border-ink aria-pressed:font-medium aria-pressed:text-ink">
            <GarmentThumbnail template={g} gender={gender} alt="" className="h-28 w-full object-contain transition-transform group-hover:scale-105" />
            {g.name}
          </button>
        ))}
      </div>
      <h4 className="mt-5 font-medium">{active.name} · {PIECE_TITLE[active.piece]}</h4>
      <p className="mt-1 text-sm text-slate">{active.detail}</p>
      <button type="button" onClick={() => onEdit(active)}
        className="mt-4 min-h-11 w-full cursor-pointer bg-ink text-sm font-medium text-white hover:bg-ink/85">
        Design silhouette
      </button>
      <button type="button" className={`mt-4 ${action}`} onClick={() => onEdit(SUIT_STUDIO_SAMPLE)}>
        Use standalone jacket sample
      </button>
    </section>
  );
}

export function SilhouetteControls({ silhouette, onChange, gender, onGender }: CutProps & {
  silhouette: ProductSilhouette;
  onChange: (silhouette: ProductSilhouette) => void;
}) {
  const source = GARMENTS.find(g => g.id === silhouette.sourceId)!;
  const widths = silhouette[gender];
  const labels = source.piece === "trousers"
    ? ["Waist", "Hips", "Knee", "Leg opening"]
    : ["Shoulders", "Chest", "Waist", "Hem"];
  return (
    <section aria-labelledby="silhouette-heading" className="mt-4 border-t border-ink/10 pt-4">
      <div className="flex items-center justify-between gap-3">
        <h4 id="silhouette-heading" className="font-medium">{source.name} silhouette</h4>
        <button type="button" disabled={!widths.some(Boolean)} onClick={() => onChange({ ...silhouette, [gender]: [0, 0, 0, 0] })}
          className="cursor-pointer text-sm underline underline-offset-4 disabled:opacity-40">Reset cut</button>
      </div>
      <CutPicker gender={gender} onGender={onGender} />
      <p className="my-3 text-xs leading-5 text-slate">Move left to narrow or right to widen. Zero matches the original. Each cut has its own settings.</p>
      {labels.map((label, index) => (
        <label key={label} className="flex min-h-11 items-center gap-3 text-sm">
          <span className="w-20">{label}</span>
          <input type="range" aria-label={label} min={-10} max={10} value={widths[index]}
            onChange={event => {
              const next: Widths = [...widths];
              next[index] = event.target.valueAsNumber;
              onChange({ ...silhouette, [gender]: next });
            }}
            className="h-9 min-w-0 flex-1 cursor-pointer accent-ink" />
          <span className="w-6 text-right tabular-nums">{widths[index] > 0 ? "+" : ""}{widths[index]}</span>
        </label>
      ))}
      <label className="mt-3 flex cursor-pointer items-start gap-3 border-y border-ink/10 py-4">
        <input type="checkbox" checked={silhouette.listed} onChange={e => onChange({ ...silhouette, listed: e.target.checked })}
          className="mt-1 size-4 shrink-0 accent-ink" />
        <span className="text-sm font-medium">Show in Custom Made
          <span className="mt-1 block text-xs font-normal text-slate">
            {silhouette.listed ? `Save to list this style under ${PIECE_TITLE[source.piece]} alongside ${source.name}.` : "Only visible in the studio until you select this option and save."}
          </span>
        </span>
      </label>
    </section>
  );
}
