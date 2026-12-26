# BROZER Lens

[![Tests](https://github.com/PRABHUSIDDARTH/BROZER-LENS/actions/workflows/test.yml/badge.svg)](https://github.com/PRABHUSIDDARTH/BROZER-LENS/actions/workflows/test.yml)

**Stuck on a confusing web page? Show Lens a screenshot. It blacks out your personal details in your browser, says in plain English, Tamil or Hindi what the screen wants, and checks it with other agentic sites.**

**Live:** [BROZER Lens](https://brozer-lens.pages.dev/) and the demo [college fee portal](https://kaveri-fee-desk.pages.dev/) it can ask

Lens is an open agentic website for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Most of the web has no agents. Lens lets agents help with those pages anyway, from a screenshot, without seeing who you are.

![A fee screen that asks for Rs. 4,450 does not match the college's own site, which says Rs. 1,450](docs/screenshots/5-does-not-match.png)

**Without an AI key:**

1. Add a screenshot, capture a window, or share one straight from an Android phone. There are made-up ones to try.
2. The text is read on your device. Names, phone numbers, Aadhaar, PAN, UPI IDs, bank details, codes and any word Lens does not know become tags such as `[Phone number 1]`. You check them.
3. Lens says what the screen wants, how much, by when, what to do next and which button cannot be undone. It warns about signs of a scam and can read the answer aloud.
4. If another agentic site can help, Lens asks it after you agree to the exact words that leave. It compares a fee screen with the college's own site, and checks a job offer with [Nijama](https://nijama.tnjobs.site/), a live site that another team runs.

**With your own AI key**, ask anything in your own language. The guide points at the right button and writes the steps, a second agent reviews risky screens, and both sites above are partners of the guide.

## The two sites

| Folder | What it is | Agent network |
| --- | --- | --- |
| `sites/lens` | BROZER Lens | `screen_guide`: `lens_guide` and `safety_reviewer` |
| `sites/portal` | Exam fee portal of Kaveri Valley College, a made-up college | `exam_fee_desk`: `fee_desk` |

They run on two origins and follow [MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md). Any site can call either one. Lens shares one read, `check_text`, which checks a button or message. The portal shares `get_fee_rules` and `quote_exam_fee`. Lens calls those two, and Nijama's `check_offer_text`, through the action bridge even when there is no AI key. The portal also runs Lens's privacy guard.

## Run it

Needs Node.js 22 or newer.

```shell
git clone https://github.com/PRABHUSIDDARTH/BROZER-LENS.git
cd BROZER-LENS
npm install
npm run build
npm run serve        # Lens on http://127.0.0.1:8080, portal on http://localhost:8081
```

## Publish it

The sites need two different hosts, because a partner on the same origin gets no consent card.

**From GitHub:** add the repository secrets `CLOUDFLARE_API_TOKEN` (with Pages edit access) and `CLOUDFLARE_ACCOUNT_ID`, then run the **Deploy** workflow from the Actions tab. It creates both Cloudflare Pages projects and prints their addresses.

**From your computer:**

```shell
npm run build -- --lens https://YOUR-LENS.pages.dev --portal https://YOUR-PORTAL.pages.dev
npx wrangler pages deploy dist/portal --project-name YOUR-PORTAL
npx wrangler pages deploy dist/lens --project-name YOUR-LENS
```

The addresses are written into the agent files, so build again if one changes. Any static host works if it applies the rules in each `_headers` file.

## How your details stay out

| Step | Where |
| --- | --- |
| The picture is read on the device by a bundled copy of Tesseract. It is never uploaded. | `sites/lens/js/reader.js` |
| Details are found by shape, by label, and by the box beside or below a label. Then every word that is not ordinary English, and every number that is not a date, an amount, a time or a small count, is hidden too. | `js/guard/detect.js`, `js/guard/words`, `js/layout.js` |
| Agents can read the screen only through `get_screen`, and only after you approve. Any change to what is hidden takes the approval back. | `js/lens-state.js` |
| What the page's own scripts send by fetch, XMLHttpRequest, beacon, WebSocket or EventSource passes a guard. It cleans the body, field names, numbers and headers. It finds a number with any separators or spelled out in words, one part of a name, and encoded or reversed copies. It refuses bodies it cannot read, and addresses or credentials that hold a hidden value. | `js/guard/egress.js`, `js/guard/vault.js` |
| Text on a screen is data. A line that gives orders to an AI is reported as a warning, not followed. | `js/risk.js`, `screen_guide.hocon` |

**Limits.** Lens can miss a detail in a blurry picture, or a name made of ordinary words, such as Rose Hill, with no label. It also hides some harmless words, such as brand names, until you show them. Tamil and Hindi screens are read less accurately than English ones, and only common names and names beside a label are found there. It can misread a number, so compare amounts with your own screen. "No scam signs found" does not prove that a page is genuine. Your AI provider receives the approved text and your chat. The guard does not see links, pictures, form posts, workers or what a partner site does in its own frame. The Content Security Policy in `_headers` keeps pictures, forms and workers on this site, a link opens only when you press it, and partners only get text that agents wrote from tags. An agent that rewrites a detail in a way nobody planned for, such as a riddle, can get past it.

### Reuse the guard

`sites/lens/js/guard` has no dependencies, and every site may load it. The demo portal runs it too. In any page with agents:

```js
import { installGuard } from "https://brozer-lens.pages.dev/js/guard/index.js";

const vault = installGuard();              // before the agent runtime loads
vault.hide("98765 43210", "PHONE");        // agents now see [Phone number 1]
```

`installGuard()` also searches what the visitor types in the chat. The same file exports `Vault`, `EgressGuard`, `redactText` and `detect`.

## Tests

```shell
npm test                              # rules, redaction, state and fees
npm run build && npm run test:browser # visits in Chrome: with a stand-in AI that tries to leak, without a key, and Tamil and Hindi screens
node tests/browser/amounts.mjs        # how often an amount is misread
node tests/exam/run.mjs               # a score on lines the rules were never tuned on
```

### How good are the rules?

`tests/exam/exam.json` was written on 26 December 2026, before the rules were rewritten. The first run gave:

| | Right |
| --- | --- |
| Private parts hidden on screens | 30 of 30 |
| Private parts hidden in chat | 7 of 7 |
| Useful words left readable | 34 of 35 |
| Risky buttons marked as final | 13 of 16 |
| Harmless text not marked as final | 10 of 10 |
| Scam messages warned about | 11 of 11 |
| Honest messages without a warning | 9 of 9 |

This is a small set of English lines, written by the same team as the rules. Expect lower scores on real screens. After that run we changed the rules for two of the three missed buttons, so later runs of this exam are no longer a fair test.

The organisers' checker, from a copy of [agentic-web](https://github.com/cognizant-ai-labs/agentic-web):

```shell
node conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## Where it came from

Lens is a new project, started after the challenge opened. Its privacy layer grew out of our earlier browser extension, [BROZER-v2](https://github.com/padmanabhansb08/BROZER-v2), a fork of [WebBrain](https://github.com/webbrain-one/webbrain). The ideas carried over are the in-memory vault with tags, blacking out screenshots, and checking a value before it is used. The code was written again for an ordinary web page, and no WebBrain code is included. See [NOTICE](NOTICE) for everything else we build on.

## Team

[Prabhu Siddarth A V](https://github.com/PRABHUSIDDARTH) and [padmanabhansb08](https://github.com/padmanabhansb08)

Licensed under [Apache-2.0](LICENSE).
