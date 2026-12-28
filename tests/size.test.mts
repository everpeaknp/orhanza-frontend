import assert from "node:assert/strict";
import { test } from "node:test";
import { fitAt, isSizeProfile, recommendSize, suggestSize, type SizeAnswers } from "../lib/size.ts";

const him: SizeAnswers = { gender: "men", height: 175, weight: 70, chest: 0, stomach: 0, hips: 0, fit: "Regular" };

test("suggestSize", () => {
  assert.equal(suggestSize("men", 175, 70), 32);
  assert.equal(suggestSize("women", 163, 58), 28);
  assert.ok(suggestSize("men", 175, 90) > suggestSize("men", 175, 70));
  assert.equal(suggestSize("women", 190, 35), 25);
  assert.equal(suggestSize("men", 150, 160), 40);
});

test("shape and fit move the recommendation", () => {
  assert.equal(recommendSize(him).size, suggestSize("men", 175, 70));
  assert.equal(recommendSize({ ...him, chest: 1, stomach: 1, hips: 1 }).size, 33);
  assert.ok(recommendSize({ ...him, fit: "Slim" }).exact < recommendSize(him).exact);
  assert.ok(recommendSize({ ...him, fit: "Classic" }).exact > recommendSize(him).exact);
});

test("between two sizes, and outside the range", () => {
  assert.equal(recommendSize(him).between, null);
  assert.equal(recommendSize({ ...him, weight: 72 }).between, 33); // 32.44
  assert.equal(recommendSize({ ...him, weight: 73 }).between, 32); // 32.66 rounds up to 33
  const big = recommendSize({ ...him, weight: 160 });
  assert.deepEqual([big.size, big.outside, big.between], [40, true, null]);
  assert.equal(recommendSize({ ...him, gender: "women", height: 200, weight: 35 }).outside, true);
});

test("fitAt compares every size with the body", () => {
  assert.deepEqual(fitAt(him, 32).areas.map((a) => a.label), ["Ideal", "Ideal", "Ideal", "Ideal"]);
  assert.deepEqual(fitAt(him, 28).areas.map((a) => a.label), ["Snug", "Snug", "Snug", "Shorter"]);
  assert.deepEqual(fitAt(him, 36).areas.map((a) => a.label), ["Roomy", "Roomy", "Roomy", "Longer"]);
  assert.equal(fitAt({ ...him, stomach: 1 }, 32).areas[1].label, "Snug");
  // the recommended size always matches best
  for (const weight of [50, 61, 72.5, 84, 97]) for (const chest of [-1, 0, 1] as const) {
    const a = { ...him, weight, chest };
    const best = recommendSize(a).size;
    assert.ok(fitAt(a, best).match >= fitAt(a, best + 1).match - 3 && fitAt(a, best).match >= fitAt(a, best - 1).match - 3);
  }
});

test("only a complete saved profile is trusted", () => {
  assert.ok(isSizeProfile({ ...him, size: 32 }));
  assert.ok(!isSizeProfile(him));
  assert.ok(!isSizeProfile({ ...him, size: 99 }));
  assert.ok(!isSizeProfile({ ...him, size: 32, height: "175" }));
  assert.ok(!isSizeProfile(null));
});
