# Devpost submission

## Tagline

Show it any confusing screen. It hides who you are, tells you what to press, and checks the page with other agentic sites.

## Description

**The problem.** People get stuck on fee portals, scholarship forms and payment messages, and one wrong press can cost money. Asking an AI means sharing a screenshot full of phone numbers, IDs and codes. And most of these pages have no agents to ask.

**What Lens does.** Add a screenshot, capture a window, or share one from an Android phone. Lens reads it inside your browser and blacks out personal details, including Aadhaar, PAN, UPI IDs, one-time codes and any word it does not know. You check them. Then it says in plain English, Tamil or Hindi what the screen wants, how much, by when, what to do next and which button cannot be undone. It warns about signs of a scam and can read the answer aloud. All of this works with no AI key.

**How it uses the open agentic web.** Lens turns a page without agents into one that agents can help with. A fake fee screen asks for Rs. 4,450. With one press, and after a card that shows exactly what leaves, Lens asks the college's own agentic site, which says Rs. 1,450. A job offer goes to Nijama, a live job-scam checker that another team runs. Both answers come through the action bridge, even without a key. With a key, a two-agent network runs in the visitor's browser: the guide points at the right button, writes the steps and calls the same partners, and a separate safety reviewer checks risky screens. Any site can call Lens to check a button or message.

**What we share.** The privacy guard is a small module with no dependencies that any agentic site can load with one import. It swaps personal details for tags and checks what the page's own scripts send, including part of a name, regrouped or spelled-out numbers, and encoded or reversed copies. Our demo college runs it too.

**What is new.** Lens was started after the challenge opened. Its privacy layer grew out of our earlier BROZER extension, a fork of WebBrain, and was written again for the open web. No WebBrain code is included.

**Limits.** It can miss a detail in a blurry picture, miss a name that is an ordinary word, or misread a number, and it finds fewer names in Tamil and Hindi, so nothing is shared until you have checked it.

## Video script (about 1 minute 45 seconds)

Say it in your own words, on camera or as a voice-over. Add your AI key before you record, and keep the settings panel closed. Practise once: this is close to the two-minute limit.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The Lens home page | "My college fee link came in a message. Is it real? If I ask an AI, I have to show it my name and my numbers. BROZER Lens fixes both." |
| 0:12 | Press the Exam fee link sample | "I add the screenshot. It's read here, on my device, and my details are blacked out. If it missed something, I drag over it." |
| 0:27 | Press Looks right. Tell me what to do | "No AI yet. It tells me what the screen wants, what to do, and which button can't be undone." |
| 0:38 | Press Compare with the college's own site, then Ask it | "Now it asks the college's own agentic site. This card shows exactly what leaves. The college says 1,450. This screen says 4,450. So I don't pay." |
| 0:55 | Switch the page to Tamil | "The whole answer is in Tamil too, for people who don't read English well." |
| 1:03 | Job offer sample, Check with Nijama | "This job offer goes to Nijama, a site another team built. My name and number stay hidden." |
| 1:18 | College exam fee sample, with your key added: ask what the screen wants | "With my own AI key, the guide points at the button and writes the steps." |
| 1:35 | The For builders section | "Any agentic site can use our privacy guard with one import. That's BROZER Lens." |

## Row for docs/agentic_websites.md

Open a pull request to the agentic-web repository with this row, and put in your team name:

`|https://brozer-lens.pages.dev/|BROZER Lens| Stuck on a confusing page or message? Add a screenshot: personal details are blacked out in the browser, and Lens says in English, Tamil or Hindi what it wants, what to do and which button cannot be undone. No AI key needed. After a consent card it compares a fee screen with the college's own agentic site and checks a job offer with Nijama. Two agents answer questions with a key. Callable by peers: its bridge shares `check_text`, and any site can load its privacy guard with one import.| YOUR-TEAM | [Link](https://brozer-lens.pages.dev/screen_guide.network.json) |`

## Before you submit

- [ ] Everyone on the team is an adult where they live, and one person is named as the representative.
- [ ] padmanabhansb08 has agreed in writing to the Apache-2.0 release.
- [x] Both sites are live on https, on two different hosts: https://brozer-lens.pages.dev/ and https://kaveri-fee-desk.pages.dev/
- [ ] The checker says `Result: PASS` for both live addresses, with a real key set:
      `CONFORMANCE_OTARI_API_KEY=... node conformance/check_site.mjs https://brozer-lens.pages.dev/`
- [ ] You asked the live site at least ten real questions with a real model, including in Tamil, and the answers were right.
- [x] The repository is public: https://github.com/PRABHUSIDDARTH/BROZER-LENS
- [ ] A Tamil and a Hindi reader have checked every sentence in `sites/lens/js/words.js`.
- [ ] On the live site, the job offer sample gets a real answer from Nijama.
- [ ] The video is public on YouTube, under 2 minutes, with no music.
- [ ] Screenshots are added. If you used Otari: your account email and one problem you had.
- [ ] Submitted before 11 January 2027, 9:30 pm India time.
