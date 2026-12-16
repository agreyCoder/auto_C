import { test } from "node:test";
import assert from "node:assert/strict";
import { minor, total, money } from "../src/lib/money.ts";
test("TSh decimal input becomes exact integer minor units", () => {
  assert.equal(minor("15000.01"), 1500001);
  assert.equal(minor("0.1"), 10);
  assert.equal(total([{ quantity: 3, unit_minor: minor("99.99") }]), 29997);
  assert.equal(money(1500001), "TSh 15,000.01");
});
test("rejects scientific notation, fractional quantities and excess precision", () => {
  for (const input of ["-1", "1e5", "1.001", "abc"])
    assert.throws(() => minor(input));
  assert.throws(() => total([{ quantity: 1.5, unit_minor: 100 }]));
});
