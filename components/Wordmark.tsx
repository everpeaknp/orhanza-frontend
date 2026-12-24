/** The ORHANZA lettering from the logo, as a sharp vector painted in the current text colour. Size it with a height or width class. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block bg-current [mask:url(/images/orhanza-wordmark.svg)_center/contain_no-repeat] ${className}`}
      style={{ aspectRatio: "2712 / 442" }}
    />
  );
}
