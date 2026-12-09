# Kagi and Google: time to the first result title

Code and data for three paired searches on November 26, 2026, plus a separate local gzip experiment. In the [pilot](pilot-2026-11-26.csv), Kagi finished downloading the initial HTML in 90 to 95 ms. Its first result title entered the DOM a median of 1,221 ms later than Google's. Three searches on one setup cannot estimate what a typical user will see.

## Repeat the search measurements

Use Node.js 24.2 or later. The Playwright command below downloads a separate WebKit build; it doesn't use your everyday browser profile.

```sh
npm install --no-save --package-lock=false playwright@1.65.2
npx playwright install webkit
node search-timing.mjs
```

The [runner](search-timing.mjs) adapts the original browser-session code into a standalone script. It repeats the three successful pairs in their recorded order, signed out, in one WebKit context with one tab per engine. It prints each complete pair as a line of JSON. Each timestamp is in milliseconds from navigation start. The first-title measurement stops when a nonempty result heading enters the DOM. It does not measure paint, LCP, or search quality. The historical CSV also includes first-contentful-paint timings collected by the original session.

If a consent or human-verification screen interrupts a pair, the script stops instead of recording it as a slow search. A search redesign can also invalidate the selectors.

## Repeat the local gzip experiment

```sh
bun gzip-sse.mjs
```

The [experiment](gzip-sse.mjs) uses only a loopback HTTP server. It writes the first event immediately and ends the stream 100 ms later. It times when the client can read the full first event across four payload sizes and two payload types, with no compression, gzip, and gzip with `Z_SYNC_FLUSH` after the first event. The [original timings](gzip-sse-2026-11-26.csv) show how gzip can delay an event. They do not establish that gzip caused the wait on Kagi.

Timings include the local HTTP request. The first gzip request can include connection setup that later requests reuse, so don't treat small differences between cells as a compression cost.
