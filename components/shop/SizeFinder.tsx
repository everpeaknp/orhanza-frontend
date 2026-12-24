"use client";

import { useState } from "react";
import { cmToFeetInches } from "@/lib/fit-advisor";
import { suggestSize } from "@/lib/size";

/** "Find my size": height + weight → a suggested size, which is also selected in the picker above. */
export function SizeFinder({ gender, onSize }: { gender: "men" | "women"; onSize: (size: number) => void }) {
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [result, setResult] = useState<number | null>(null);

  const field = "mt-1 min-h-11 w-full border border-charcoal/20 bg-white px-3 focus:border-charcoal focus:outline-none";

  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="btn btn-outline min-h-11 !px-5 !py-3">
        Find my size
      </button>

      {open && (
        <form
          className="mt-3 border border-charcoal/10 bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const size = suggestSize(gender, Number(height), Number(weight));
            setResult(size);
            onSize(size);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">
              Height (cm)
              <input type="number" inputMode="decimal" required min={130} max={220} value={height} onChange={(e) => { setHeight(e.target.value); setResult(null); }} placeholder="170" className={field} />
            </label>
            <label className="text-sm">
              Weight (kg)
              <input type="number" inputMode="decimal" required min={35} max={160} step="any" value={weight} onChange={(e) => { setWeight(e.target.value); setResult(null); }} placeholder="65" className={field} />
            </label>
          </div>
          {Number(height) >= 130 && Number(height) <= 220 && <p className="mt-2 text-xs text-slate">Height: {cmToFeetInches(Number(height))}</p>}
          <button type="submit" className="btn mt-3 w-full bg-charcoal text-ivory hover:bg-black">Suggest my size</button>
          <p role="status" className="mt-3 text-sm empty:hidden">
            {result !== null && <>Suggested size: <strong>{result}</strong>. It is selected above. Your tailor will confirm it with your measurements.</>}
          </p>
        </form>
      )}
    </div>
  );
}
