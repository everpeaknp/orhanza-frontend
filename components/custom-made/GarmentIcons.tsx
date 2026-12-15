"use client";

/**
 * Tailored garment icons for selecting Ensemble, Jacket, Waistcoat, Trousers, and Studio Photo.
 */
import type { PieceKey } from "@/lib/custom-made";

type IconProps = {
  className?: string;
  size?: number;
};

/** 3-piece suit ensemble icon (jacket + inner waistcoat + trousers). */
export function EnsembleIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {/* Jacket top & shoulders */}
      <path d="M8.5 3 5 5l-1.5 8.5h3L7.5 7v7.5h9V7l1 6.5h3L19 5l-3.5-2-3.5 4.5L8.5 3Z" />
      {/* Trousers bottom */}
      <path d="M8.5 14.5 8 21.5h3.2l.8-5 .8 5H16l-.5-7" />
    </svg>
  );
}

/** Tailored suit jacket / blazer icon with notched lapels, sleeves & waist buttons. */
export function JacketIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M8.5 3.5 4.5 6 3 19.5h3.5L7.5 9v11.5h9V9l1 10.5H21L19.5 6l-4-2.5L12 10.5 8.5 3.5Z" />
      <path d="M8.5 3.5 6.8 8.2 12 12.5l5.2-4.3L15.5 3.5" />
      <path d="M12 12.5v8" />
      <circle cx="12" cy="14.5" r="0.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Sleeveless tailored waistcoat / vest icon with V-neck, button placket & twin front points. */
export function WaistcoatIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 3.5 5.5 5c.9 2.3 1 4.8 0 7l.5 7 3.5 2 2.5-2.2 2.5 2.2 3.5-2 .5-7c-1-2.2-.9-4.7 0-7L16 3.5 12 11 8 3.5Z" />
      <path d="M12 11v7.8" />
      <circle cx="12" cy="13" r="0.55" fill="currentColor" stroke="none" />
      <circle cx="12" cy="15.2" r="0.55" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.4" r="0.55" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Tailored trousers icon with waistband, belt loops & centre press lines. */
export function TrousersIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6.5 3.5h11l1 5.5-1.2 12h-4.1L12 10.5 10.8 21H6.7L5.5 9l1-5.5Z" />
      <path d="M6.1 6.2h11.8" />
      <path d="M9 3.5v2.7M12 3.5v2.7M15 3.5v2.7" />
    </svg>
  );
}

/** Studio photograph frame / camera viewfinder icon. */
export function StudioPhotoIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 7.5h3.2L8.8 5h6.4l1.6 2.5H20v11.5H4V7.5Z" />
      <circle cx="12" cy="13.2" r="3.3" />
    </svg>
  );
}

/** Collared shirt with a front placket and long sleeves. */
export function ShirtIcon({ className = "", size = 18 }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M8.5 3.5 4.5 6 2.5 18.5l3.5 1L7.5 9v11.5h9V9L18 19.5l3.5-1-2-12.5-4-2.5L12 7 8.5 3.5Z" />
      <path d="m8.5 3.5 1 6L12 7l2.5 2.5 1-6M12 7v13.5M11.8 12h.4M11.8 16h.4" />
    </svg>
  );
}

export function PieceGarmentIcon({
  piece,
  size = 18,
  className = "",
}: {
  piece: PieceKey;
  size?: number;
  className?: string;
}) {
  if (piece === "jacket") return <JacketIcon size={size} className={className} />;
  if (piece === "shirt") return <ShirtIcon size={size} className={className} />;
  if (piece === "waistcoat") return <WaistcoatIcon size={size} className={className} />;
  return <TrousersIcon size={size} className={className} />;
}
