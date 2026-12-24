import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestSize } from "../lib/size.ts";

test("suggestSize", () => {
  assert.equal(suggestSize("men", 175, 70), 32);
  assert.equal(suggestSize("women", 163, 58), 28);
  assert.ok(suggestSize("men", 175, 90) > suggestSize("men", 175, 70));
  assert.equal(suggestSize("women", 190, 35), 25);
  assert.equal(suggestSize("men", 150, 160), 40);
});
