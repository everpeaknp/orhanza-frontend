import type { Build } from "@/lib/size";

type Props = {
  gender: "men" | "women";
  heightCm: number;
  weightKg: number;
  chest?: Build;
  stomach?: Build;
  hips?: Build;
  /** Dresses the figure in a suit this many sizes away from their own (0 = their size). */
  suit?: number | null;
};

const scaleFor = (heightCm: number) => 0.76 + ((heightCm - 130) / 90) * 0.24;
const crown = (heightCm: number) => 402 - 388 * scaleFor(heightCm); // where the top of the head lands

/** A human silhouette beside a height rule. It grows with height and fills out with weight and shape. Illustration only. */
export function BodyFigure({ gender, heightCm, weightKg, chest: chestBuild = 0, stomach = 0, hips = 0, suit = null }: Props) {
  const bmi = weightKg / (heightCm / 100) ** 2;
  const g = Math.min(1, Math.max(-0.3, (bmi - 22) / 20)); // 0 = average build
  const men = gender === "men";
  const scale = scaleFor(heightCm);

  // half-widths, measured out from the centre line
  const neck = (men ? 9 : 7.5) + g * 5;
  const shoulder = (men ? 44 : 36) + g * 11;
  const chest = (men ? 30 : 25) + g * 18 + chestBuild * 3;
  const waist = (men ? 23 : 19) + g * 30 + stomach * 4;
  const hip = (men ? 29 : 34) + g * 21 + hips * 4;
  const leg = 15 + g * 5; // distance to the middle of each leg
  const knee = (men ? 8.5 : 8) + g * 5;
  const ankle = 4.8 + g * 2;
  const arm = (men ? 7 : 5.8) + g * 4;
  const elbow = Math.max(shoulder + 3, waist + arm + 5);
  const wrist = Math.max(shoulder + 7, hip + arm + 6);

  const x = (dx: number) => +(100 + dx).toFixed(1);

  // one half of the head-to-toe outline and one arm; both are mirrored for the other side
  const body = `M${x(-0.4)},62 L${x(neck)},62 L${x(neck)},74
    C${x(neck + 2)},82 ${x(shoulder - 17)},83 ${x(shoulder - 8)},90
    C${x(shoulder - 6)},108 ${x(chest)},112 ${x(chest)},126
    C${x(chest - 1)},146 ${x(waist)},156 ${x(waist)},174
    C${x(waist)},190 ${x(hip)},196 ${x(hip)},216
    C${x(hip + 1)},248 ${x(leg + knee + 3)},274 ${x(leg + knee)},302
    C${x(leg + knee + 2.5)},322 ${x(leg + ankle + 2)},358 ${x(leg + ankle)},386
    Q${x(leg + ankle + 10)},397 ${x(leg + ankle + 8)},402
    L${x(leg - ankle)},402 L${x(leg - ankle)},386
    C${x(leg - ankle - 1)},358 ${x(leg - knee - 2)},326 ${x(leg - knee)},302
    C${x(leg - knee - 1)},276 ${x(1.5)},258 ${x(-0.4)},232 Z`;

  const limb = `M${x(shoulder - 15)},87
    C${x(shoulder - 1)},85 ${x(shoulder + 3)},96 ${x(shoulder + 3)},112
    C${x(shoulder + 4)},134 ${x(elbow + arm)},154 ${x(elbow + arm * 0.8)},172
    C${x(elbow + arm * 1.1)},190 ${x(wrist + 3.5)},214 ${x(wrist + 3.2)},232
    C${x(wrist + 8)},240 ${x(wrist + 7)},252 ${x(wrist + 3)},261
    Q${x(wrist - 1)},265 ${x(wrist - 3)},258
    C${x(wrist - 4)},248 ${x(wrist - 5)},240 ${x(wrist - 3.2)},232
    C${x(wrist - 5)},212 ${x(elbow - arm)},192 ${x(elbow - arm * 0.9)},172
    C${x(elbow - arm * 0.9)},150 ${x(chest - 2)},142 ${x(chest - 4)},122
    C${x(shoulder - 14)},108 ${x(shoulder - 18)},96 ${x(shoulder - 15)},87 Z`;

  // The suit follows the body with a little room, more or less of it in other sizes.
  const off = Math.min(6, Math.max(-6, suit ?? 0));
  const ease = Math.max(0.8, 3 + off * 1.8);
  const hem = 240 + off * 4;
  const cuff = 228 + off * 3.2;
  const jacket = `M${x(-0.4)},100 L${x(neck + 1)},77
    C${x(neck + 7)},82 ${x(shoulder - 16)},82 ${x(shoulder - 7 + ease / 2)},89
    C${x(shoulder - 5 + ease)},108 ${x(chest + ease)},112 ${x(chest + ease)},126
    C${x(chest + ease - 1)},146 ${x(waist + ease + 1)},156 ${x(waist + ease + 1)},174
    C${x(waist + ease + 1)},192 ${x(hip + ease + 1)},200 ${x(hip + ease + 1)},${hem - 8}
    Q${x(hip + ease + 1)},${hem} ${x(hip + ease - 7)},${hem}
    L${x(9)},${hem} Q${x(1)},${hem - 8} ${x(-0.4)},${hem - 44} Z`;
  const lapel = `M${x(neck)},74 L${x(neck + 5)},80 L${x(neck + 13)},106 L${x(neck + 6)},110 L${x(neck + 10)},115 L${x(0)},160 Z`;

  return (
    <svg viewBox="-64 0 264 420" aria-hidden className="size-figure h-full w-full">
      <defs>
        <clipPath id="legs"><rect x="0" y="205" width="200" height="183" /></clipPath>
        <clipPath id="shoes"><rect x="0" y="388" width="200" height="20" /></clipPath>
        <clipPath id="sleeve"><rect x="0" y="80" width="260" height={cuff - 80} /></clipPath>
        {/* lit down the centre, falling off towards the edges */}
        <linearGradient id="skin" gradientUnits="userSpaceOnUse" x1="100" y1="0" x2="170" y2="0">
          <stop offset="0" stopColor="#dcc299" />
          <stop offset=".55" stopColor="#c6a577" />
          <stop offset="1" stopColor="#a98a5e" />
        </linearGradient>
        <radialGradient id="floor">
          <stop offset="0" stopColor="#000" stopOpacity=".18" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g stroke="currentColor" fill="currentColor" className="text-ink/35">
        <line x1="-36" x2="-36" y1={crown(220)} y2="402" />
        {[130, 140, 150, 160, 170, 180, 190, 200, 210, 220].map((cm) => (
          <g key={cm}>
            <line x1="-36" x2={cm % 20 ? -30 : -26} y1={crown(cm)} y2={crown(cm)} />
            {cm % 20 === 0 && <text x="-41" y={crown(cm) + 3.5} textAnchor="end" fontSize="10" stroke="none">{cm}</text>}
          </g>
        ))}
      </g>
      <line x1="-36" x2="122" y1={crown(heightCm)} y2={crown(heightCm)} stroke="#B98B45" strokeDasharray="2 3" />
      <circle cx="-36" cy={crown(heightCm)} r="4" fill="#B98B45" />
      <ellipse cx="100" cy="403" rx={56 + g * 16} ry="8" fill="url(#floor)" />
      <g fill="url(#skin)" transform={`translate(100 402) scale(${scale.toFixed(3)}) translate(-100 -402)`}>
        {/* long hair sits behind the head and shoulders */}
        {!men && <path fill="#a98a5e" d="M100,9 C80,9 77,28 78,46 C79,64 74,78 70,88 Q84,94 92,84 L108,84 Q116,94 130,88 C126,78 121,64 122,46 C123,28 120,9 100,9 Z" />}
        <path d={`M100,14 C${x(12 + g * 2)},14 ${x(17 + g * 3)},24 ${x(16 + g * 3)},38 C${x(15 + g * 4)},56 ${x(8 + g * 4)},68 100,68 C${x(-8 - g * 4)},68 ${x(-15 - g * 4)},56 ${x(-16 - g * 3)},38 C${x(-17 - g * 3)},24 ${x(-12 - g * 2)},14 100,14 Z`} />
        {[false, true].map((mirror) => (
          <g key={String(mirror)} transform={mirror ? "matrix(-1 0 0 1 200 0)" : undefined}>
            <path d={body} />
            <path d={limb} />
            {suit !== null && (
              <>
                <path d={body} clipPath="url(#shoes)" fill="#2b211a" />
                <path d={body} clipPath="url(#legs)" fill="#26282e" stroke="#26282e" strokeWidth={Math.max(1, ease)} />
                <path d={limb} clipPath="url(#sleeve)" fill="#2b2d34" stroke="#2b2d34" strokeWidth={Math.max(1.5, ease * 1.3)} />
                <path d={jacket} fill="#33363e" stroke="#1d1f24" strokeWidth=".8" />
              </>
            )}
          </g>
        ))}
        {suit !== null && (
          <>
            <path d={`M${x(-neck - 1)},70 L${x(neck + 1)},70 L${x(neck + 1)},84 L100,162 L${x(-neck - 1)},84 Z`} fill="#f6f3ec" />
            <path d={`M${x(-neck - 1)},69 L100,86 L${x(neck + 1)},69 L${x(neck - 1)},92 L100,86 L${x(-neck + 1)},92 Z`} fill="#fff" stroke="#cfc9bd" strokeWidth=".7" />
            {[false, true].map((mirror) => (
              <path key={String(mirror)} d={lapel} transform={mirror ? "matrix(-1 0 0 1 200 0)" : undefined} fill="#24262c" stroke="#14151a" strokeWidth=".7" />
            ))}
            <circle cx="100" cy="168" r="1.8" fill="#B98B45" />
          </>
        )}
      </g>
    </svg>
  );
}
