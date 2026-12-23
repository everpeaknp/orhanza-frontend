"use client";

import { useState } from "react";
import { getLining, LINING_COLOURS, LINING_COUNT, LINING_PRINTS } from "@/lib/linings";

export function LiningPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const selected = getLining(value);
  const [print, setPrint] = useState(selected.print);

  const chip = "min-h-10 cursor-pointer border px-2.5 text-[11px] transition-colors md:min-h-8";

  return (
    <section aria-labelledby="cm-lining-h" className="cm-fade">
      <h2 id="cm-lining-h" className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate">
        Jacket lining ({LINING_COUNT})
      </h2>
      <p className="mt-1.5 text-[20px] font-light leading-tight tracking-[-0.02em] md:text-[22px]" aria-live="polite">
        {selected.name}
      </p>

      <div role="group" aria-label="Lining design" className="mt-3 flex flex-wrap gap-1">
        {LINING_PRINTS.map((p) => (
          <button key={p.id} type="button" aria-pressed={print === p.id}
            onClick={() => { setPrint(p.id); onChange(`${p.id}-${selected.colour}`); }}
            className={`${chip} ${print === p.id ? "border-ink bg-ink text-ivory" : "border-ink/15 hover:border-ink"}`}>
            {p.name}
          </button>
        ))}
      </div>

      <div role="group" aria-label="Lining colour" className="mt-4 grid grid-cols-3 gap-2">
        {LINING_COLOURS.map((c) => {
          const lining = getLining(`${print}-${c.id}`);
          const on = selected.id === lining.id;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => onChange(lining.id)}
              className={`cursor-pointer border p-1 text-left focus-visible:outline-2 focus-visible:outline-gold ${on ? "border-ink ring-1 ring-ink" : "border-ink/12 hover:border-ink/50"}`}>
              <span aria-hidden className="block h-20 w-full bg-[length:56px_56px]" style={{ backgroundImage: `url("${lining.thumb}")` }} />
              <span className="mt-1 block truncate text-[10px] font-medium">{c.name}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
