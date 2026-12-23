import assert from "node:assert/strict";
import test from "node:test";
import { getTie, TIE_CUTS, tieCode, tieCollar, TIES } from "../lib/ties.ts";

test("every tie and cut survives being stored in a link", () => {
  assert.equal(new Set(TIES.map((t) => t.image)).size, TIES.length);
  for (const tie of TIES) for (const cut of TIE_CUTS) {
    const code = tieCode(tie, cut);
    assert.ok(!/[,?&]/.test(code));
    assert.deepEqual(getTie(code), { tie, cut });
  }
  assert.equal(getTie("unknown.slim"), null);
  assert.equal(getTie(undefined), null);
});

test("only folded collars take a tie", () => {
  assert.ok(tieCollar({ id: "spread-collar" }));
  assert.ok(tieCollar({ id: "button-down" }));
  assert.equal(tieCollar({ id: "mandarin-collar" }), null);
});
