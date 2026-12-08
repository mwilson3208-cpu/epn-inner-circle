import logo from "@/assets/epn-inner-circle-logo.png.asset.json";
import mono from "@/assets/epn-monogram.png.asset.json";

/** Full horizontal logo. Never narrower than 160px; always on the charcoal surface. */
export function Logo({ width = 240 }: { width?: number }) {
  return (
    <div className="logo-surface inline-block p-3">
      <img
        src={logo.url}
        alt="Entrepreneur Power Network, The Inner Circle"
        style={{ width: Math.max(160, width), height: "auto" }}
      />
    </div>
  );
}

export function Monogram({ size = 36 }: { size?: number }) {
  return <img src={mono.url} alt="EPN" width={size} height={size} className="logo-surface rounded-full" />;
}
