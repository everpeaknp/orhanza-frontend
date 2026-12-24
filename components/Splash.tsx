/** Logo loading screen on a full page load. CSS-only, so it always clears even if scripts are slow or fail. */
export function Splash() {
  return (
    <div aria-hidden className="splash">
      <div className="splash-logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/orhanza-logo.jpg" alt="" width={852} height={852} fetchPriority="high" />
        <span className="splash-line" />
      </div>
    </div>
  );
}
