# Devpost submission

## Tagline

Help with any confusing screen, without showing the AI who you are.

## Description

**The problem.** People get stuck on fee portals, scholarship forms and payment screens, and one wrong press can cost money. An AI could help, but asking means sharing a screenshot full of phone numbers, IDs and codes. And most of these sites have no agents to ask.

**What Lens does.** Add a screenshot. Lens reads it inside your browser and blacks out personal details, including Aadhaar, PAN, UPI IDs and one-time codes. Words and numbers it does not know are hidden too. You check the exact text before anything is shared. Fixed rules show which buttons cannot be undone and warn about signs of a scam, even with no AI key. The rules cover English, Tamil and Hindi. Then ask in your own language: the guide explains the screen, points at the right button and writes the steps. A separate safety reviewer checks risky screens.

**How it uses the open agentic web.** Lens publishes a two-agent network that runs in the visitor's browser on the visitor's own model and key. When the screen belongs to a site with its own agents, Lens asks that site for the official steps, after a consent card. Our second site, a made-up college's exam fee portal, shows this across two origins. Any site can call Lens to check a button or message.

**What we share.** The privacy guard is a small module with no dependencies. It swaps personal details for tags and checks what the page's own scripts send, including part of a name, regrouped numbers, and encoded or reversed copies.

**What is new.** Lens was started after the challenge opened. Its privacy layer grew out of our earlier BROZER extension, a fork of WebBrain, and was written again for the open web. No WebBrain code is included.

**Limits.** It can miss a detail in a blurry picture, miss a name that is an ordinary word, or misread a number, and it finds fewer names in Tamil and Hindi, so nothing is shared until you have checked it.

## Video script (about 1 minute 45 seconds)

Say it in your own words, on camera or as a voice-over. Add your AI key before you record, and keep the settings panel closed.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The Lens home page | "This is a normal fee portal. If I'm stuck and ask an AI, I have to show it my name, my phone number and my ID. BROZER Lens fixes that." |
| 0:12 | Press the College exam fee sample | "I add a screenshot. It's read here, on my device. Nothing has been uploaded." |
| 0:25 | Point at the black bars and the text list | "My details are blacked out, and this list is exactly what the AI will get. It also hides words it doesn't know. If it missed something, I drag over it." |
| 0:40 | Press Let the assistant read this | "These rules run without AI. They tell me which button can't be undone." |
| 0:52 | Ask what the screen wants | "Now I ask. The guide points at the button and writes the steps." |
| 1:08 | Ask the college for the official steps, then Allow | "This college site has its own agent, on another address. Lens asks me first, then checks the official last date." |
| 1:25 | Cashback sample | "Here's a trick message. A PIN never brings money in. A second agent marks the risky line." |
| 1:38 | The For builders section | "Any site can call Lens, and our privacy guard is open source. That's BROZER Lens." |

## Row for docs/agentic_websites.md

Open a pull request to the agentic-web repository with this row, and put in your team name:

`|https://brozer-lens.pages.dev/|BROZER Lens| Stuck on a confusing page? Add a screenshot: personal details are blacked out in the browser, fixed rules show which button cannot be undone, and two agents explain the rest. Asks a site's own agent for official steps after a consent card. Callable by peers: its bridge shares check_text with every site.| YOUR-TEAM | [Link](https://brozer-lens.pages.dev/screen_guide.network.json) |`

## Before you submit

- [ ] Everyone on the team is an adult where they live, and one person is named as the representative.
- [ ] padmanabhansb08 has agreed in writing to the Apache-2.0 release.
- [x] Both sites are live on https, on two different hosts: https://brozer-lens.pages.dev/ and https://kaveri-fee-desk.pages.dev/
- [ ] The checker says `Result: PASS` for both live addresses, with a real key set:
      `CONFORMANCE_OTARI_API_KEY=... node conformance/check_site.mjs https://brozer-lens.pages.dev/`
- [ ] You asked the live site at least ten real questions with a real model, including in Tamil, and the answers were right.
- [x] The repository is public: https://github.com/PRABHUSIDDARTH/BROZER-LENS
- [ ] The video is public on YouTube, under 2 minutes, with no music.
- [ ] Screenshots are added. If you used Otari: your account email and one problem you had.
- [ ] Submitted before 11 January 2027, 9:30 pm India time.
