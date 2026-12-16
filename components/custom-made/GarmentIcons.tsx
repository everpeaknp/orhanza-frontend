import type { Gender, PieceKey } from "@/lib/custom-made";

type IconProps = {
  gender?: Gender;
  className?: string;
  size?: number;
};

// Keep the distinguishing lines legible at the smaller sizes in the Pieces list.
const outlines = {
  jacket: {
    women: "M9 3 5 5 2 19h3l2-10q2 5 0 12h3l2-2 2 2h3q-2-7 0-12l2 10h3L19 5l-4-2-3 9Z",
    men: "M9 3 4 5 2 19h3l2-10v12h3l2-2 2 2h3V9l2 10h3L20 5l-5-2-3 9Z",
    detail: "M12 12v7",
  },
  waistcoat: {
    women: "M9 3 6 4q1 5-2 7 2 4 1 8l4 2 3-2 3 2 4-2q-1-4 1-8-3-2-2-7l-3-1-3 8Z",
    men: "M9 3 6 4q1 5-2 7v8l5 2 3-2 3 2 5-2v-8q-3-2-2-7l-3-1-3 8Z",
    detail: "M12 11v8",
  },
  trousers: {
    women: "M7 3h10c0 3 2 4 2 7l-1.5 11h-4L12 10l-1.5 11h-4L5 10c0-3 2-4 2-7Z",
    men: "M6 3h12l1 7-1 11h-4.5L12 10l-1.5 11H6L5 10Z",
    detail: "M6 6h12",
  },
  shirt: {
    women: "M9 3 5 5 2 11l4 2 1-2q1 4 0 9 5 2 10 0-1-5 0-9l1 2 4-2-3-6-4-2Z",
    men: "M9 3 4 5 1.5 11 6 13l1-2v9q5 2 10 0v-9l1 2 4.5-2L20 5l-5-2Z",
    detail: "M9 3l3 4 3-4M12 7v14",
  },
  ensemble: {
    women: "M9 3 5 5 3 13h3l1-5q2 3 0 6h10q-2-3 0-6l1 5h3l-2-8-4-2-3 5Z",
    men: "M9 3 5 5 3 13h3l1-5v6h10V8l1 5h3l-2-8-4-2-3 5Z",
    detail: "M8 14v7h3l1-5 1 5h3v-7",
  },
};

function GarmentIcon({ piece, gender = "men", size = 20, className }: IconProps & { piece: PieceKey | "ensemble" }) {
  const outline = outlines[piece];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={size < 20 ? 1.5 : 1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={outline[gender]} />
      <path d={outline.detail} />
    </svg>
  );
}

export function EnsembleIcon(props: IconProps) {
  return <GarmentIcon piece="ensemble" {...props} />;
}

export function PieceGarmentIcon(props: IconProps & { piece: PieceKey }) {
  return <GarmentIcon {...props} />;
}
