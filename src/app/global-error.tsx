"use client";
/** The last resort, when even the page frame breaks: a plain page with the error text and a reload. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#EFE9DF", color: "#3A2316", fontFamily: "system-ui, sans-serif", padding: 16 }}>
        <div style={{ maxWidth: 560, background: "#FFF6E8", borderRadius: 18, padding: 24, boxShadow: "0 6px 0 rgba(120,70,30,.15)" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: 24 }}>Something tripped</h1>
          <p style={{ margin: "0 0 12px" }}>Your saved things are safe. Reload to try again, and if it keeps happening, send this message along:</p>
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 12, background: "#F2E2C6", padding: 12, borderRadius: 10 }}>{`${error.name}: ${error.message}\n${(error.stack ?? "").split("\n").slice(0, 4).join("\n")}\n${ua}`}</pre>
          <button type="button" onClick={() => location.reload()} style={{ marginTop: 12, border: 0, borderRadius: 999, padding: "10px 18px", background: "#D2692A", color: "#FFF6E8", fontWeight: 700, fontSize: 15 }}>Reload</button>
        </div>
      </body>
    </html>
  );
}
