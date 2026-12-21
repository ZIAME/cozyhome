// Builds supabase/functions/notify/index.ts: one self-contained file you can paste into the Supabase editor.
// It embeds the prayer engine, the daily topic, the notification rules and the 30-day bin rule from src/lib, and the topic list,
// so the server and the app always agree. Run: node scripts/build-push-function.mjs
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const src = p => readFileSync(new URL(p, root), "utf8").replace(/^import .*\n/gm, "").replace(/^export /gm, "").trim();
export const parts = { prayer: src("src/lib/prayer.ts"), topic: src("src/lib/daily-topic.ts"), rules: src("src/lib/notify-rules.ts"), trash: src("src/lib/trash-rules.ts") };
const topics = readFileSync(new URL("src/data/library-topics.json", root), "utf8").trim();
const out = readFileSync(new URL("scripts/notify-template.deno.txt", root), "utf8")
  .replace("/*__PRAYER__*/", () => parts.prayer).replace("/*__TOPIC__*/", () => parts.topic)
  .replace("/*__RULES__*/", () => parts.rules).replace("/*__TRASH__*/", () => parts.trash).replace("/*__TOPICS__*/", () => topics);
writeFileSync(new URL("supabase/functions/notify/index.ts", root), out);
console.log("wrote supabase/functions/notify/index.ts", out.length, "chars");
