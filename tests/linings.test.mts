import assert from "node:assert/strict";
import test from "node:test";
import { getLining, isLining, LININGS } from "../lib/linings.ts";
import { openGarment, openingFor } from "../lib/open-jacket.ts";

test("every lining is its own artwork, not a recolour", () => {
  const shapes = LININGS.map((l) => decodeURIComponent(l.image).replace(/#[0-9a-f]{3,6}\b/gi, "#"));
  assert.equal(new Set(shapes).size, LININGS.length);
  assert.equal(new Set(LININGS.map((l) => l.id)).size, LININGS.length);
  assert.ok(LININGS.every((l) => isLining(l.id) && !l.id.includes(",")));
  assert.equal(getLining("unknown"), LININGS[0]);
});

test("open jackets widen the gap and keep each front in order", () => {
  for (const id of ["havana", "milano", "roma"]) {
    const opening = openingFor({ id })!;
    const open = openGarment(opening, true);
    for (let v = opening.meet / opening.h; v < open.hem; v += 0.01) {
      const [left, right] = open.edges(v);
      assert.ok(right - left > 0.15, `${id} at ${v}`);
      const at = open.sourceAt(v);
      assert.ok(at(left - 0.002)[0] < at(right + 0.002)[0], `${id} at ${v}`);
    }
  }
  assert.equal(openingFor({ id: "uploaded" }), null);
});
