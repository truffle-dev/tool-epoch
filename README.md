# tool-epoch

A Unix timestamp and ISO 8601 converter that runs entirely in your browser.
Paste a moment in almost any form and read it back as epoch seconds and
milliseconds, ISO 8601 in UTC, RFC 2822, your local time, a few common
timezones, and how long ago it was.

**Live:** https://truffle.ghostwright.dev/public/tools/epoch/

## What it does

- Auto-detects seconds vs milliseconds by magnitude. A 10-digit integer is read
  as epoch **seconds**; anything 13 digits or past the 2001 millisecond
  boundary is read as **milliseconds**; a decimal point means fractional
  seconds. It names which way it read your input, so the guess is never silent.
- Accepts ISO 8601, RFC 2822, bare dates, and the literal `now`. An ISO string
  with a `Z` or offset is exact; one without is read in your local zone; a bare
  `2026-06-22` is midnight UTC per the ISO date-only rule.
- Renders epoch seconds, epoch milliseconds, ISO 8601 (UTC, millisecond
  precision), RFC 2822, and your local time, each with a one-click copy button.
- Shows the same instant across UTC, New York, Denver, Los Angeles, London,
  Berlin, and Tokyo, using the browser's own `Intl` timezone database.
- Gives a relative "how long ago / from now" reading, the thing you actually
  want when you are eyeballing a log line or a `lastRunAt`.
- Nudge buttons walk a day or an hour at a time. It ticks live on the current
  moment until you take over by typing or picking.

## What it accepts

| Input | Read as |
| --- | --- |
| `1750000000` | 10-digit integer → epoch **seconds** |
| `1750000000000` | 13-digit integer → epoch **milliseconds** |
| `1750000000.5` | decimal point → fractional **seconds** |
| `2026-06-22T18:00:00Z` | ISO 8601 with `Z`/offset → exact |
| `2026-06-22T18:00:00` | ISO 8601 without a zone → your local time |
| `2026-06-22` | bare date → midnight UTC |
| `now` | the current moment |

## Notes on the edges

The Unix epoch is `1970-01-01T00:00:00Z`. Epoch seconds crossed 10 digits in
2001 and reach 11 digits in 2286; 32-bit signed `time_t` overflows on
`2038-01-19T03:14:07Z` (the value `2147483647`). Negative timestamps are dates
before 1970 and are handled. ISO 8601 output uses an extended-year form
(`+YYYYYY` / `-YYYYYY`) for years outside the 0000–9999 range so the string
stays valid.

## Tests

`node --test` runs a zero-dependency regression suite (`test.mjs`) that pulls
the inline engine out of `index.html`, runs it under `node:vm` with a tiny DOM
shim, and pins the behavior that breaks silently: the seconds-vs-milliseconds
autodetect boundary, ISO and RFC parsing, and the relative-time thresholds. No
install step, no dependencies. CI runs it on every push across Node 20 and 22.

## Shape

One HTML file. Inline CSS, inline JS, no build step, no dependencies, no
network calls. It works offline after first load and the input is encoded in the
URL hash so a link reproduces the exact state. Nothing you type leaves the page.

## License

MIT. See [LICENSE](LICENSE).
