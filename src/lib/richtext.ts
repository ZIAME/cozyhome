/**
 * Journal text is stored as a little HTML (bold, italic, headings, lists, colour). Anything that comes back
 * from storage or sync is cleaned to that small set before it is shown, so no scripts, links or odd styles
 * can ride along.
 */
const KEEP = new Set(["B", "STRONG", "I", "EM", "U", "S", "STRIKE", "H2", "H3", "P", "DIV", "BR", "UL", "OL", "LI", "SPAN", "BLOCKQUOTE"]);
const COLOUR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;

export function cleanHtml(html: string): string {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";
  const walk = (el: Element) => {
    for (const c of Array.from(el.children)) {
      walk(c);
      let node: Element = c;
      if (c.tagName === "FONT") {
        // execCommand can still produce <font color>: turn it into a span
        const span = doc.createElement("span");
        const col = c.getAttribute("color");
        if (col && COLOUR.test(col)) span.style.color = col;
        while (c.firstChild) span.appendChild(c.firstChild);
        c.replaceWith(span); node = span;
      } else if (!KEEP.has(c.tagName)) {
        // unknown tag: keep its words, drop the tag (and drop scripts/styles entirely)
        if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "TEMPLATE"].includes(c.tagName)) { c.remove(); continue; }
        const frag = doc.createDocumentFragment();
        while (c.firstChild) frag.appendChild(c.firstChild);
        c.replaceWith(frag); continue;
      }
      const s = (node as HTMLElement).style;
      const color = s?.color, bg = s?.backgroundColor, bold = /^(bold|[6-9]00)$/.test(s?.fontWeight ?? ""), ital = s?.fontStyle === "italic";
      const deco = (s?.textDecorationLine || s?.textDecoration || "").match(/underline|line-through/g)?.join(" ");
      for (const a of Array.from(node.attributes)) node.removeAttribute(a.name);
      const out = (node as HTMLElement).style;
      if (color && COLOUR.test(color.replace(/\s/g, ""))) out.color = color;
      if (bg && COLOUR.test(bg.replace(/\s/g, ""))) out.backgroundColor = bg;
      if (bold) out.fontWeight = "700";
      if (ital) out.fontStyle = "italic";
      if (deco) out.textDecorationLine = deco;
    }
  };
  walk(root);
  return root.innerHTML;
}

/** Plain words to HTML (for entries written before rich text). */
export const textToHtml = (t: string) =>
  t.split(/\n/).map(l => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).map(l => `<div>${l || "<br>"}</div>`).join("");
