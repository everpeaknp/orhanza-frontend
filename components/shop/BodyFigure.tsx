/** A human silhouette that grows with height and fills out with weight (relative to height). Illustration only. */
export function BodyFigure({ gender, heightCm, weightKg }: { gender: "men" | "women"; heightCm: number; weightKg: number }) {
  const bmi = weightKg / (heightCm / 100) ** 2;
  const g = Math.min(1, Math.max(-0.3, (bmi - 22) / 20)); // 0 = average build
  const men = gender === "men";
  const scale = 0.76 + ((heightCm - 130) / 90) * 0.24;

  // half-widths, measured out from the centre line
  const neck = (men ? 9 : 7.5) + g * 5;
  const shoulder = (men ? 44 : 36) + g * 11;
  const chest = (men ? 30 : 25) + g * 18;
  const waist = (men ? 23 : 19) + g * 30;
  const hip = (men ? 29 : 34) + g * 21;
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

  return (
    <svg viewBox="0 0 200 420" aria-hidden className="h-full w-full">
      <defs>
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
      <ellipse cx="100" cy="403" rx={56 + g * 16} ry="8" fill="url(#floor)" />
      <g fill="url(#skin)" transform={`translate(100 402) scale(${scale.toFixed(3)}) translate(-100 -402)`}>
        {/* long hair sits behind the head and shoulders */}
        {!men && <path fill="#a98a5e" d="M100,9 C80,9 77,28 78,46 C79,64 74,78 70,88 Q84,94 92,84 L108,84 Q116,94 130,88 C126,78 121,64 122,46 C123,28 120,9 100,9 Z" />}
        <path d={`M100,14 C${x(12 + g * 2)},14 ${x(17 + g * 3)},24 ${x(16 + g * 3)},38 C${x(15 + g * 4)},56 ${x(8 + g * 4)},68 100,68 C${x(-8 - g * 4)},68 ${x(-15 - g * 4)},56 ${x(-16 - g * 3)},38 C${x(-17 - g * 3)},24 ${x(-12 - g * 2)},14 100,14 Z`} />
        {[false, true].map((mirror) => (
          <g key={String(mirror)} transform={mirror ? "matrix(-1 0 0 1 200 0)" : undefined}>
            <path d={body} />
            <path d={limb} />
          </g>
        ))}
      </g>
    </svg>
  );
}
