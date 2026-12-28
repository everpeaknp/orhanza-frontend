"use client";

import { ArrowLeft, Check, Lock, Pencil, PersonStanding, Ruler, Shirt, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useShortlist } from "@/components/ShortlistProvider";
import { BodyFigure } from "@/components/shop/BodyFigure";
import { cmToFeetInches, kgToLbs } from "@/lib/fit-advisor";
import { useLenis } from "@/lib/lenis";
import { fitAt, FITS, recommendSize, SIZES, type Build, type Fit, type SizeAnswers, type SizeProfile } from "@/lib/size";

type Gender = SizeAnswers["gender"];
type Props = {
  gender: Gender;
  /** Show a saved size from either collection, when the visitor is not looking at one piece. */
  anyGender?: boolean;
  onClose: () => void;
  onSelect: (profile: SizeProfile) => void;
};

const STEPS = [{ name: "Size", Icon: Ruler }, { name: "Shape", Icon: PersonStanding }, { name: "Fit", Icon: Shirt }];
const RESULT = STEPS.length;
const average = (gender: Gender): SizeAnswers => ({
  gender, height: gender === "men" ? 175 : 163, weight: gender === "men" ? 70 : 58, chest: 0, stomach: 0, hips: 0, fit: "Regular",
});
const shapes: { key: "chest" | "stomach" | "hips"; label: Record<Gender, string>; options: [string, string, string] }[] = [
  { key: "chest", label: { men: "Chest", women: "Bust" }, options: ["Slimmer", "Average", "Broader"] },
  { key: "stomach", label: { men: "Stomach", women: "Stomach" }, options: ["Flatter", "Average", "Rounder"] },
  { key: "hips", label: { men: "Hips", women: "Hips" }, options: ["Narrower", "Average", "Fuller"] },
];
const fitNotes: Record<Fit, string> = {
  Slim: "Close through the chest and waist.",
  Regular: "The balance our tailors start from.",
  Classic: "More room to move, or to layer underneath.",
};
const segment = (on: boolean) =>
  `min-h-11 px-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? "bg-ink text-white" : "text-ink/75 hover:text-ink"}`;
const roundButton = "grid size-11 shrink-0 place-items-center bg-card text-lg hover:bg-field focus-visible:outline-2 focus-visible:outline-ink";

/** "Find my size": height and weight, then shape, then fit, and how every size would sit. Render it to open it. */
export function SizeFinder({ gender, anyGender = false, onClose, onSelect }: Props) {
  // a native modal <dialog> gives focus trapping, Escape to close and focus return for free
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const lenis = useLenis();
  const { sizeProfile, setSizeProfile } = useShortlist();
  const known = sizeProfile && (anyGender || sizeProfile.gender === gender) ? sizeProfile : null;
  const [answers, setAnswers] = useState<SizeAnswers>(() => known ?? average(gender));
  const [step, setStep] = useState(known ? RESULT : 0);
  const [metric, setMetric] = useState(true);
  const [picked, setPicked] = useState<number | null>(known?.size ?? null); // a size they tapped, instead of ours
  const best = recommendSize(answers);
  const size = picked ?? best.size;
  const { areas, match } = fitAt(answers, size);

  useEffect(() => {
    const el = dialog.current;
    if (!el?.open) el?.showModal();
    lenis?.stop();
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { lenis?.start(); document.documentElement.style.overflow = overflow; };
  }, [lenis]);

  // bring the shown size into the middle of the strip
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [step, size]);

  const close = () => dialog.current?.close();
  const answer = (change: Partial<SizeAnswers>) => { setAnswers((a) => ({ ...a, ...change })); setPicked(null); };
  // sliders nobody has touched follow the collection's average
  const pickGender = (next: Gender) => {
    const start = average(answers.gender);
    const untouched = answers.height === start.height && answers.weight === start.weight;
    answer(untouched ? { gender: next, height: average(next).height, weight: average(next).weight } : { gender: next });
  };
  const go = (to: number) => {
    setStep(to);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const choose = () => {
    const profile = { ...answers, size };
    setSizeProfile(profile);
    onSelect(profile);
    close();
  };

  const sliders = [
    metric
      ? { key: "height", label: "Height", value: answers.height, min: 130, max: 220, per: 1, text: String(Math.round(answers.height)), unit: "cm" }
      : { key: "height", label: "Height", value: answers.height / 2.54, min: 52, max: 86, per: 2.54, text: cmToFeetInches(answers.height), unit: "" },
    metric
      ? { key: "weight", label: "Weight", value: answers.weight, min: 35, max: 160, per: 1, text: String(Math.round(answers.weight)), unit: "kg" }
      : { key: "weight", label: "Weight", value: answers.weight * 2.20462, min: 78, max: 352, per: 1 / 2.20462, text: String(kgToLbs(answers.weight)), unit: "lb" },
  ] as const;

  const title = ["Let’s find your fit", "Your shape", "How do you like it to fit?", `Size ${size}`][step];

  return (
    <dialog
      ref={dialog}
      aria-labelledby="size-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      className="size-drawer"
    >
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center justify-between border-b border-charcoal/10 px-5 py-2">
          <h2 id="size-title" className="text-2xl">Find my size</h2>
          <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center text-xl">✕</button>
        </div>

        <div data-lenis-prevent className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5 py-4">
          <div className="flex max-h-96 min-h-48 flex-1 items-center bg-card py-3">
            <div className="h-full min-w-0 flex-[3]">
              <BodyFigure gender={answers.gender} heightCm={answers.height} weightKg={answers.weight}
                chest={answers.chest} stomach={answers.stomach} hips={answers.hips}
                suit={step < 2 ? null : step === 2 ? FITS.indexOf(answers.fit) - 1 : size - best.exact + FITS.indexOf(answers.fit) - 1} />
            </div>
            <div className="flex-[2] pr-3 text-center">
              {step < RESULT ? (
                <>
                  <p className="text-xs text-slate">Live estimate</p>
                  <p role="status" aria-label={`Estimated size ${best.size}`} className="my-1 text-5xl">{best.size}</p>
                  <p className="text-xs text-slate">{step < 2 ? "Gets sharper in the next steps" : "Ready when you are"}</p>
                </>
              ) : (
                <>
                  <div className="relative mx-auto size-24">
                    <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90" fill="none" strokeWidth="4">
                      <circle cx="50" cy="50" r="46" stroke="#dcdcdc" />
                      <circle cx="50" cy="50" r="46" stroke="#B98B45" strokeLinecap="round" pathLength={100} strokeDasharray={`${match} 100`} className="transition-[stroke-dasharray] duration-500" />
                    </svg>
                    <span className="absolute inset-0 grid place-items-center text-4xl">{size}</span>
                  </div>
                  <p role="status" className="mt-2 text-xs">{match}% fit match</p>
                </>
              )}
            </div>
          </div>

          {step < RESULT && (
            <ol className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              {STEPS.map(({ name, Icon }, i) => (
                <li key={name} aria-current={i === step ? "step" : undefined} className={`border-t-2 pt-2 transition-colors ${i <= step ? "border-ink text-ink" : "border-ink/15 text-slate"}`}>
                  <Icon size={16} aria-hidden className="mx-auto mb-1" />{name}
                </li>
              ))}
            </ol>
          )}

          <h3 ref={heading} tabIndex={-1} className={`mt-5 text-xl outline-none ${step === RESULT ? "sr-only" : ""}`}>{title}</h3>

          {step === 0 && (
            <>
              <p className="mt-1 text-sm text-slate">Two measurements are all it takes. Drag to adjust.</p>
              <div role="group" aria-label="Collection" className="mt-4 grid grid-cols-2 bg-card">
                {([["men", "Menswear"], ["women", "Womenswear"]] as const).map(([g, label]) => (
                  <button key={g} type="button" aria-pressed={answers.gender === g} onClick={() => pickGender(g)} className={segment(answers.gender === g)}>{label}</button>
                ))}
              </div>
              {sliders.map((s) => {
                const set = (n: number) => answer({ [s.key]: Math.min(s.key === "height" ? 220 : 160, Math.max(s.key === "height" ? 130 : 35, n * s.per)) });
                return (
                  <div key={s.key} className="mt-3">
                    <div className="flex items-end justify-between">
                      <div aria-hidden>
                        <p className="text-sm">{s.label}</p>
                        <p className="text-3xl leading-tight">{s.text} <span className="text-sm text-slate">{s.unit}</span></p>
                      </div>
                      {s.key === "height" && (
                        <div role="group" aria-label="Units" className="mb-1 flex bg-card">
                          {([[true, "cm · kg"], [false, "ft · lb"]] as const).map(([m, label]) => (
                            <button key={label} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)} className={`${segment(metric === m)} !px-3 !text-xs`}>{label}</button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="button" aria-label={`Less ${s.key}`} onClick={() => set(Math.round(s.value) - 1)} className={roundButton}>−</button>
                      <input type="range" aria-label={s.label} aria-valuetext={`${s.text} ${s.unit}`} min={s.min} max={s.max} value={Math.round(s.value)}
                        onChange={(e) => set(Number(e.target.value))} className="size-range min-w-0 flex-1"
                        style={{ "--fill": `${((Math.round(s.value) - s.min) / (s.max - s.min)) * 100}%` } as CSSProperties} />
                      <button type="button" aria-label={`More ${s.key}`} onClick={() => set(Math.round(s.value) + 1)} className={roundButton}>+</button>
                    </div>
                  </div>
                );
              })}
              <p className="mt-3 flex items-center gap-2 text-xs text-slate"><Lock size={13} aria-hidden className="shrink-0" />Kept only on this device, so every piece shows your size.</p>
            </>
          )}

          {step === 1 && (
            <>
              <p className="mt-1 text-sm text-slate">Clothes fit bodies, not numbers. Not sure? Leave it at average.</p>
              {shapes.map((s) => (
                <div key={s.key} role="group" aria-label={s.label[answers.gender]} className="mt-4">
                  <p aria-hidden className="mb-1.5 text-sm">{s.label[answers.gender]}</p>
                  <div className="grid grid-cols-3 bg-card">
                    {s.options.map((label, i) => (
                      <button key={label} type="button" aria-pressed={answers[s.key] === i - 1} onClick={() => answer({ [s.key]: (i - 1) as Build })} className={segment(answers[s.key] === i - 1)}>{label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}

          {step === 2 && (
            <>
              <p className="mt-1 text-sm text-slate">We size around the way you wear it.</p>
              <div role="group" aria-label="Fit" className="mt-4 grid gap-2">
                {FITS.map((f) => (
                  <button key={f} type="button" aria-pressed={answers.fit === f} onClick={() => answer({ fit: f })}
                    className={`flex min-h-16 items-center justify-between gap-3 border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${answers.fit === f ? "border-ink bg-card" : "border-ink/15 hover:border-ink/50"}`}>
                    <span><span className="block">{f}</span><span className="mt-0.5 block text-xs text-slate">{fitNotes[f]}</span></span>
                    <span aria-hidden className={`grid size-6 shrink-0 place-items-center ${answers.fit === f ? "bg-ink text-white" : "border border-ink/20"}`}>{answers.fit === f && <Check size={14} />}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === RESULT && (
            <>
              <p className="mt-4 text-sm">
                {best.outside
                  ? `You are outside our standard ${SIZES[0]}–${SIZES[SIZES.length - 1]} range. ${best.size} is the closest, and your tailor will cut to your measurements.`
                  : best.between
                    ? `You’re between ${Math.min(best.size, best.between)} and ${Math.max(best.size, best.between)}. Tap the other one to compare.`
                    : `${best.size} is your best match. Tap any size to see how it would fit.`}
              </p>
              <div ref={strip} role="group" aria-label="Compare sizes" className="relative no-scrollbar mt-2 overflow-x-auto">
                <div className="relative flex w-max bg-card pt-6" style={{ backgroundImage: "linear-gradient(#fff 24px, transparent 24px)" }}>
                  <span aria-hidden className="absolute top-0 -translate-x-1/2 text-center text-[11px] leading-none text-[#8c6a2f]"
                    style={{ left: `${(Math.min(40.3, Math.max(24.7, best.exact)) - 24.5) * 48}px` }}>
                    You<span className="mx-auto mt-1 block size-1.5 rounded-full bg-gold" />
                  </span>
                  {SIZES.map((s) => (
                    <button key={s} type="button" aria-label={`Size ${s}${s === best.size ? ", recommended" : ""}`} aria-pressed={s === size} onClick={() => setPicked(s)}
                      className={`${segment(s === size)} w-12 !px-0 focus-visible:!outline-offset-[-3px] focus-visible:!outline-gold`}>{s}</button>
                  ))}
                </div>
              </div>
              <div className="mt-2 flex min-h-11 items-center gap-3 text-xs text-slate">
                {size === best.size ? "The size we recommend for you" : (
                  <>
                    Showing {size}. We recommend {best.size}.
                    <button type="button" onClick={() => setPicked(null)} className="flex min-h-11 items-center gap-1.5 text-ink underline underline-offset-4"><Undo2 size={13} aria-hidden /> Back to {best.size}</button>
                  </>
                )}
              </div>

              <div aria-hidden className="grid grid-cols-[3.5rem_1fr_3.5rem] gap-3 text-[11px] text-slate">
                <span /><span className="flex justify-between"><span>Snug</span><span>Ideal</span><span>Roomy</span></span><span />
              </div>
              <dl className="mt-1">
                {areas.map((a) => (
                  <div key={a.area} className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center gap-3 border-b border-ink/10 py-2.5 text-sm">
                    <dt>{a.area}</dt>
                    <div aria-hidden className="relative h-0.5 bg-ink/15">
                      <span className="absolute inset-y-0 left-[37.5%] right-[37.5%] bg-gold" />
                      <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink transition-[left] duration-500 ease-out" style={{ left: `${50 + Math.min(4, Math.max(-4, a.off)) * 12.5}%` }} />
                    </div>
                    <dd className="text-right text-xs">{a.label}</dd>
                  </div>
                ))}
              </dl>
              {sizeProfile && (
                <button type="button" onClick={() => { setSizeProfile(null); setAnswers(average(gender)); setPicked(null); go(0); }} className="mt-1 min-h-11 self-start text-xs text-slate underline underline-offset-4 hover:text-ink">Forget my size</button>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-charcoal/10 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex gap-2">
            {step > 0 && (
              <button type="button" aria-label={step === RESULT ? "Edit my answers" : "Back"} onClick={() => go(step === RESULT ? 0 : step - 1)} className={`${roundButton} !size-12`}>
                {step === RESULT ? <Pencil size={16} aria-hidden /> : <ArrowLeft size={18} aria-hidden />}
              </button>
            )}
            <button type="button" onClick={() => (step === RESULT ? choose() : go(step + 1))} className="btn min-h-12 flex-1 bg-charcoal text-ivory hover:bg-black">
              {step === RESULT ? `Select size ${size}` : step === 2 ? "See my size" : "Continue"}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate">An estimate. Your tailor will confirm your measurements.</p>
        </div>
      </div>
    </dialog>
  );
}
