// Brand marks. The monogram and the full horizontal logo live in public/.
// If the full logo is ever missing, set FULL_LOGO_SRC to null to draw the monogram plus the wordmark.
const FULL_LOGO_SRC: string | null = "/brand/epn-inner-circle-logo.png";
const MONOGRAM_SRC = "/icon-512.png";

/** Full horizontal logo. Never narrower than 160px; always on the charcoal surface. */
export function Logo({ width = 240 }: { width?: number }) {
  const w = Math.max(160, width);
  if (FULL_LOGO_SRC) {
    return (
      <div className="logo-surface inline-block p-3">
        <img src={FULL_LOGO_SRC} alt="Entrepreneur Power Network, The Inner Circle" style={{ width: w, height: "auto" }} />
      </div>
    );
  }
  const mark = Math.round(w * 0.28);
  return (
    <div
      className="logo-surface inline-flex items-center gap-3 p-3"
      style={{ width: w }}
      role="img"
      aria-label="Entrepreneur Power Network, The Inner Circle"
    >
      <img src={MONOGRAM_SRC} alt="" width={mark} height={mark} className="rounded-full" />
      <span className="flex flex-col leading-tight" style={{ color: "#D4A64A", whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: "Montserrat, sans-serif", fontWeight: 700, fontSize: Math.round(w * 0.042), letterSpacing: "0.06em" }}>
          ENTREPRENEUR POWER NETWORK
        </span>
        <span style={{ fontFamily: "Montserrat, sans-serif", fontWeight: 600, fontSize: Math.round(w * 0.085) }}>The Inner Circle</span>
      </span>
    </div>
  );
}

export function Monogram({ size = 36 }: { size?: number }) {
  return <img src={MONOGRAM_SRC} alt="EPN" width={size} height={size} className="logo-surface rounded-full" />;
}
