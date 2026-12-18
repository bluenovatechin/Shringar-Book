import { ImageResponse } from "next/og";

/** The picture shown when a link to the site is shared (WhatsApp, Instagram, Facebook, X, LinkedIn). */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "Shringar Book: bookings, helpers and bills for makeup and mehndi artists";

export function brandImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          background: "linear-gradient(135deg, #6b0f2b 0%, #4a081c 100%)", color: "#fdf8f3", padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", width: 64, height: 64, borderRadius: 18, background: "#c8963e", alignItems: "center", justifyContent: "center", fontSize: 38, fontWeight: 700, color: "#4a081c" }}>S</div>
          <div style={{ fontSize: 40, fontWeight: 700, color: "#fde7b0" }}>Shringar Book</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 70, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5, maxWidth: 980 }}>
            Bookings, helpers and bills for makeup and mehndi artists
          </div>
          <div style={{ marginTop: 28, fontSize: 30, color: "rgba(253,231,176,0.85)", maxWidth: 960 }}>
            Booking form link · one calendar · bills on WhatsApp
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "2px solid rgba(200,150,62,0.55)", paddingTop: 26, fontSize: 28 }}>
          <div style={{ color: "#fde7b0", fontWeight: 700 }}>shringarbook.com</div>
          <div style={{ color: "rgba(253,248,243,0.8)" }}>30 days free</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
