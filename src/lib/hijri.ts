const MONTHS = ["Muharram", "Safar", "Rabi al-Awwal", "Rabi al-Thani", "Jumada al-Ula", "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"];

/** Tabular (arithmetic) Islamic date, for browsers without Islamic calendar data. Can be a day off from Umm al-Qura. */
export function tabularHijri(d: Date) {
  const jd = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) + 2440588; // Julian day number
  const l0 = jd - 1948440 + 10632, n = Math.floor((l0 - 1) / 10631), l1 = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l1) / 5316) * Math.floor((50 * l1) / 17719) + Math.floor(l1 / 5670) * Math.floor((43 * l1) / 15238);
  const l2 = l1 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l2) / 709), day = l2 - Math.floor((709 * m) / 24), y = 30 * n + j - 30;
  return { y, m, d: day };
}

/** The Hijri date as numbers: Umm al-Qura from the browser when it really supports it, else the tabular calendar. */
export function hijriParts(d: Date): { y: number; m: number; d: number } {
  try {
    const f = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", year: "numeric" });
    if (f.resolvedOptions().calendar.startsWith("islamic")) {
      const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
      const y = parseInt(p.year ?? p.relatedYear ?? ""), m = parseInt(p.month), day = parseInt(p.day);
      const t = tabularHijri(d);
      // some phones claim support but hand back Gregorian numbers; trust them only if close to the tabular date
      if (Math.abs(y - t.y) <= 1 && m >= 1 && m <= 12 && day >= 1 && day <= 30) return { y, m, d: day };
    }
  } catch { /* old browser */ }
  return tabularHijri(d);
}

/** e.g. "1 Rajab 1448 AH" */
export function hijriText(d: Date) {
  const h = hijriParts(d);
  return `${h.d} ${MONTHS[h.m - 1]} ${h.y} AH`;
}
