import { getFabric, parseSavedKey } from "./custom-made";
import { PIECE_ORDER, PIECE_TITLE } from "./garments";
import { looks } from "./lookbook-data";
import { shopProducts } from "./shop";

/** Anything the visitor can shortlist: a shop piece ("look-<id>") or a Custom Made commission ("custom:..."). */
export type Saved = { key: string; name: string; image: string; href: string; position: string };

export { lookKey } from "./saved-key";
import { lookKey } from "./saved-key";

export function resolveSaved(key: string): Saved | null {
  const c = parseSavedKey(key);
  if (c) {
    const selected = PIECE_ORDER.filter((k) => c.pieces[k]);
    if (!selected.length) return null;
    const slug = c.choices[selected[0]].slug;
    const fabric = getFabric(slug);
    const mixed = selected.some((k) => c.choices[k].slug !== slug);
    return {
      key,
      name: mixed ? selected.map((k) => PIECE_TITLE[k]).join(" · ") :
        `Custom ${selected.length === 1 ? PIECE_TITLE[selected[0]].toLowerCase() : "suit"} — ${slug.startsWith("saved-") ? "Saved fabric" : fabric.name}`,
      image: slug.startsWith("saved-") ? "/custom-made/ui/skeleton-suit.svg" : fabric.image || fabric.thumb,
      href: `/custom-made?${c.query}`,
      position: "center",
    };
  }
  const l = looks.find((x) => lookKey(x.id) === key);
  const p = shopProducts.find((x) => x.id === l?.id);
  return l && p ? { key, name: l.name, image: p.image, href: `/shop/${p.slug}`, position: "top" } : null;
}
