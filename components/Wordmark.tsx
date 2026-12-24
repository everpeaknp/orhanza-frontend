/** The ORHANZA lettering from the logo, painted in the current text colour. Size it with a height or width class. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block bg-current [mask:url(/images/orhanza-wordmark.png)_center/contain_no-repeat] ${className}`}
      style={{ aspectRatio: "543 / 88" }}
    />
  );
}
