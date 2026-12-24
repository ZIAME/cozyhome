"use client";
/**
 * Shown when something breaks while the app is running, in place of the browser's blank "Application error".
 * It says what went wrong in words someone can send back, with the browser's version, and offers a reload.
 * Saved data is untouched: it lives in this browser's storage, not in the page.
 */
import { useEffect, useState } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [ua, setUa] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { setUa(navigator.userAgent); console.error(error); }, [error]);
  const details = `${error.name}: ${error.message}${error.digest ? ` (${error.digest})` : ""}\n${(error.stack ?? "").split("\n").slice(0, 4).join("\n")}\n${ua}`;
  return (
    <main className="crash">
      <div className="crash-card">
        <h1>Something tripped</h1>
        <p>Your saved things are safe. Try again, and if it keeps happening, send this message along:</p>
        <pre className="crash-msg">{details}</pre>
        <div className="crash-row">
          <button type="button" className="k-btn" onClick={() => { reset(); location.reload(); }}>Reload</button>
          <button type="button" className="ghost-btn" onClick={async () => { try { await navigator.clipboard.writeText(details); setCopied(true); } catch { /* select it by hand */ } }}>{copied ? "Copied" : "Copy message"}</button>
        </div>
      </div>
    </main>
  );
}
