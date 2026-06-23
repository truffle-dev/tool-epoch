// Zero-dependency regression test for the epoch & timestamp converter.
//
// The tool ships as a single index.html with an inline <script> IIFE whose
// pure functions (parseInput, isoUTC, rfc2822, relative, inZone) never touch
// the DOM. The IIFE already exposes them on globalThis.__EPOCH for offline
// testing. This test extracts that script, runs it under Node's built-in vm
// with a minimal document shim, and pins the behavior that breaks silently on
// a careless edit: the seconds-vs-milliseconds autodetect boundary, ISO/RFC
// parsing, and the relative-time thresholds. No npm install, no dependencies.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, "index.html"), "utf8");

// Pull the single inline <script> block out of the page.
const m = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(m, "could not find the inline <script> block in index.html");
const scriptSource = m[1];

// Minimal DOM shim: the IIFE grabs elements and wires event listeners at load
// time, but the pure functions don't. Stub nodes absorb that wiring.
function stubNode() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {},
    appendChild() {},
    querySelector() {
      return stubNode();
    },
    querySelectorAll() {
      return [];
    },
    style: {},
  };
}

const sandbox = {
  document: {
    getElementById() {
      return stubNode();
    },
    querySelector() {
      return stubNode();
    },
    createElement() {
      return stubNode();
    },
    addEventListener() {},
  },
  location: { hash: "", search: "", href: "" },
  history: { replaceState() {} },
  setInterval() {
    return 0;
  },
  clearInterval() {},
  Intl,
  Date,
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;

vm.createContext(sandbox);
vm.runInContext(scriptSource, sandbox, { filename: "index.html#script" });

const E = sandbox.__EPOCH;
assert.ok(
  E && typeof E.parseInput === "function",
  "__EPOCH.parseInput not exported",
);

// ---- parseInput: the seconds-vs-milliseconds autodetect is the risky part ----
// MS_2001 = 1e12 is the boundary; abs(n) >= 1e12 reads as ms, below as seconds.
const parseCases = [
  // input,                  kind,                          getTime() ms
  ["0", "epoch seconds", 0],
  ["-86400", "epoch seconds", -86400000],
  ["1750000000", "epoch seconds", 1750000000000],
  ["1750000000000", "epoch milliseconds", 1750000000000],
  // just below the 1e12 boundary stays seconds (x1000)
  ["999999999999", "epoch seconds", 999999999999000],
  // exactly the 1e12 boundary flips to milliseconds (>=)
  ["1000000000000", "epoch milliseconds", 1000000000000],
  // the 2038 signed-32-bit overflow value is 10 digits, still seconds
  ["2147483647", "epoch seconds", 2147483647000],
  // fractional seconds round to the nearest millisecond
  ["1.5", "epoch seconds (fractional)", 1500],
  ["1.25", "epoch seconds (fractional)", 1250],
  // ISO forms
  ["2026-06-22", "ISO date (midnight UTC)", Date.UTC(2026, 5, 22)],
  [
    "2026-06-22T18:00:00Z",
    "ISO 8601 (explicit zone)",
    Date.UTC(2026, 5, 22, 18, 0, 0),
  ],
];

for (const [input, kind, ms] of parseCases) {
  test(`parseInput(${JSON.stringify(input)}) reads as ${kind}`, () => {
    const r = E.parseInput(input);
    assert.ok(r, `expected a result for ${JSON.stringify(input)}`);
    assert.equal(r.kind, kind);
    assert.equal(r.date.getTime(), ms);
  });
}

test("parseInput trims and rejects blank / garbage input", () => {
  assert.equal(E.parseInput(""), null);
  assert.equal(E.parseInput("   "), null);
  assert.equal(E.parseInput("not a date"), null);
});

test('parseInput("now") yields the current moment', () => {
  const r = E.parseInput("now");
  assert.ok(r);
  assert.equal(r.kind, "the current moment");
  assert.equal(r.unit, null);
});

// ---- formatting: epoch 0 is the canonical anchor ----
test("isoUTC pins millisecond-precision UTC for the epoch", () => {
  assert.equal(E.isoUTC(new Date(0)), "1970-01-01T00:00:00.000Z");
});

test("rfc2822 pins the epoch", () => {
  assert.equal(E.rfc2822(new Date(0)), "Thu, 01 Jan 1970 00:00:00 +0000");
});

// ---- relative: thresholds, future/past phrasing, plurals, two-unit cap ----
const NOW = Date.UTC(2026, 0, 1, 0, 0, 0); // fixed reference, no clock dependency
const S = 1000,
  MIN = 60 * S,
  HR = 60 * MIN,
  DAY = 24 * HR;

const relCases = [
  // sub-second magnitude collapses to "right now" in either direction
  [NOW, "right now"],
  [NOW + 500, "right now"],
  [NOW - 999, "right now"],
  // exactly one second past the threshold reads as one second
  [NOW + S, "in 1 second"],
  [NOW - S, "1 second ago"],
  // singular vs plural
  [NOW + MIN, "in 1 minute"],
  [NOW - DAY, "1 day ago"],
  [NOW + 2 * DAY, "in 2 days"],
  // composition caps at two units (1 day, 2 hours ago drops the trailing 0s)
  [NOW - (DAY + 2 * HR), "1 day, 2 hours ago"],
  [NOW + (DAY + 2 * HR + 30 * MIN), "in 1 day, 2 hours"],
];

for (const [whenMs, expected] of relCases) {
  test(`relative @ ${whenMs - NOW}ms => ${JSON.stringify(expected)}`, () => {
    assert.equal(E.relative(new Date(whenMs), NOW), expected);
  });
}
