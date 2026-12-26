# BROZER Lens

[![Tests](https://github.com/PRABHUSIDDARTH/BROZER-LENS/actions/workflows/test.yml/badge.svg)](https://github.com/PRABHUSIDDARTH/BROZER-LENS/actions/workflows/test.yml)

**Stuck on a confusing web page? Show Lens a screenshot. Your personal details are blacked out in your browser before any AI reads a word.**

**Live:** [BROZER Lens](https://brozer-lens.pages.dev/) and the demo [college fee portal](https://kaveri-fee-desk.pages.dev/) it can ask

Lens is an open agentic website for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). Most of the web has no agents. Lens lets agents help with those pages anyway, from a screenshot, without seeing who you are.

![The guide points at the payment button and writes the steps, with personal details blacked out](docs/screenshots/2-guide-points-and-writes-steps.png)

1. Add a screenshot of any page, form or message, or try a made-up one.
2. The text is read on your device. Names, phone numbers, Aadhaar, PAN, UPI IDs, bank details and codes become tags such as `[Phone number 1]`.
3. You check the exact text the assistant will get. Drag over anything it missed.
4. Fixed rules show which buttons cannot be undone and warn about signs of a scam. This part needs no AI key.
5. Ask in your own language. The guide explains the screen, points at the right button and writes the steps. A second agent reviews risky screens.
6. If the site has its own agent, Lens can ask it for the official steps, after you agree.

## The two sites

| Folder | What it is | Agent network |
| --- | --- | --- |
| `sites/lens` | BROZER Lens | `screen_guide`: `lens_guide` and `safety_reviewer` |
| `sites/portal` | Exam fee portal of Kaveri Valley College, a made-up college | `exam_fee_desk`: `fee_desk` |

They run on two origins and follow [MVP Profile 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md). Any site can call either one. Lens shares one read, `check_text`, which checks a button or message. The portal shares `get_fee_rules` and `quote_exam_fee`.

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
| Details are found by shape, by label, and by the box beside or below a label. Hard-to-read numbers are hidden too. | `js/guard/detect.js`, `js/layout.js` |
| Agents can read the screen only through `get_screen`, and only after you approve. Any change to what is hidden takes the approval back. | `js/lens-state.js` |
| Every request the Lens page sends passes a guard, whoever wrote it. It replaces hidden values, also when encoded, reversed or in another case, and refuses what it cannot check. | `js/guard/egress.js`, `js/guard/vault.js` |
| Text on a screen is data. A line that gives orders to an AI is reported as a warning, not followed. | `js/risk.js`, `screen_guide.hocon` |

**Limits.** Lens can miss a detail in a blurry picture, or a name with no label. Tamil and Hindi screens are read less accurately than English ones. It can misread a number, so compare amounts with your own screen. "No scam signs found" does not prove that a page is genuine. Your AI provider receives the approved text and your chat. The guard covers requests sent by the page itself, not what a partner site does in its own frame, which only ever gets text that agents wrote from tags.

### Reuse the guard

`sites/lens/js/guard` has no dependencies. In any page with agents:

```js
import { Vault } from "./guard/vault.js";
import { EgressGuard } from "./guard/egress.js";

const vault = new Vault();
new EgressGuard(vault).install();      // before the agent runtime loads
const tag = vault.hide("98765 43210", "PHONE");
vault.allow(tag, "fees.example");      // optional: let one value go to one site
```

## Tests

```shell
npm test                              # rules, redaction, state and fees
npm run build && npm run test:browser # a full visit in Chrome, with a stand-in AI that tries to leak, then Tamil and Hindi screens
node tests/browser/amounts.mjs        # how often an amount is misread
```

The organisers' checker, from a copy of [agentic-web](https://github.com/cognizant-ai-labs/agentic-web):

```shell
node conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## Where it came from

Lens is a new project, started after the challenge opened. Its privacy layer grew out of our earlier browser extension, [BROZER-v2](https://github.com/padmanabhansb08/BROZER-v2), a fork of [WebBrain](https://github.com/webbrain-one/webbrain). The ideas carried over are the in-memory vault with tags, blacking out screenshots, and checking a value before it is used. The code was written again for an ordinary web page, and no WebBrain code is included. See [NOTICE](NOTICE) for everything else we build on.

## Team

[Prabhu Siddarth A V](https://github.com/PRABHUSIDDARTH) and [padmanabhansb08](https://github.com/padmanabhansb08)

Licensed under [Apache-2.0](LICENSE).
