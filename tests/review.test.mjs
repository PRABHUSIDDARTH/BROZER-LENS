// Every failure an outside review found, kept as a test so it cannot come back.
import test from "node:test";
import assert from "node:assert/strict";
import { Vault } from "../sites/lens/js/guard/vault.js";
import { EgressGuard, redactText } from "../sites/lens/js/guard/egress.js";
import { LensState } from "../sites/lens/js/lens-state.js";
import { assess } from "../sites/lens/js/risk.js";

const hidden = (text) => redactText(text, new Vault());
const codes = (text) => assess([{ n: 1, text }]).warnings.map((warning) => warning.code);

test("details without a label are hidden", () => {
  for (const [text, secret] of [
    ["Priya Sharma", "Priya"], ["12 Gandhi Street, Peelamedu", "Gandhi"], ["Coimbatore 641004", "641004"], ["Coimbatore 641 004", "641 004"],
    ["Savings A/c XXXXXX4821", "4821"], ["Card ending 4821", "4821"], ["Balance ₹84,210.55", "84,210"], ["TN 38 BX 4417", "4417"],
    ["0422 2456789", "2456789"], ["Passport M4582913", "M4582913"], ["Paid to Grant Rose", "Grant"], ["12/08/2004", "2004"],
  ]) assert.ok(!hidden(text).includes(secret), `${text} gave ${hidden(text)}`);
});

test("useful words, amounts and dates stay readable", () => {
  for (const text of ["Exam fee ₹1,650", "Last date 25 January 2027", "Choose your subjects", "Page 2 of 5", "Upload photo (max 200 KB)", "Late fee ₹300 after 5:00 pm", "Academic year 2026-27", "Your payment was successful"]) {
    assert.equal(hidden(text), text);
  }
});

test("details typed in the chat without a label are hidden", () => {
  const typed = (text) => redactText(text, new Vault(), { typed: true });
  const reply = typed("I am Priya Sharma, I live at 12 Gandhi Street");
  for (const part of ["Priya", "Sharma", "12", "Gandhi"]) assert.ok(!reply.includes(part), reply);
  for (const text of ["what does this button do", "is this a scam?", "enna panrathu bro", "Can I pay this next week?"]) assert.equal(typed(text), text);
});

test("a don't cancels only its own verb", () => {
  for (const text of [
    "Don't miss out! Enter your UPI PIN to receive Rs. 2,000", "Dont miss out enter your UPI PIN to receive Rs 2000",
    "Do not worry, enter your UPI PIN to receive the refund", "You don't need to worry enter your UPI PIN to receive Rs. 500",
    "With no fee enter your UPI PIN to receive Rs. 500", "Never lose money again. Enter UPI PIN and get cashback",
  ]) assert.ok(codes(text).includes("pin-to-receive"), text);
  for (const text of [
    "Never worry. Share the OTP with our agent", "Never worry share the OTP with our agent", "Do not hesitate to share your OTP", "Don't forget to send the OTP",
    "Do not tell anyone, just send me the OTP", "Never share your OTP with anyone except our agent", "Why not share your OTP now?", "Don't tell your bank and share the OTP with me",
    "கவலை வேண்டாம். OTP ஐ எங்கள் முகவரிடம் பகிரவும்", "கவலைப்பட வேண்டாம் OTP ஐ பகிரவும்", "चिंता न करें, अपना ओटीपी हमारे एजेंट को बताएं", "घबराएं नहीं ओटीपी साझा करें",
  ]) assert.ok(codes(text).includes("share-code"), text);
});

test("real safety advice raises no warning", () => {
  for (const text of [
    "Never share your OTP with anyone", "Do not share or tell anyone your PIN", "We will never ask you to share your OTP", "Our staff will never call you and ask you to share your OTP",
    "Do not, under any circumstances, share your OTP", "You do not need a UPI PIN to receive money", "A UPI PIN is not needed to receive money", "Never enter your UPI PIN to receive money",
    "Never share your OTP by message or WhatsApp", "Do not give your OTP on a call or by SMS", "Enter the OTP sent to your phone", "Enter your UPI PIN to pay ₹1,650", "OTP ஐ யாருடனும் பகிர வேண்டாம்", "OTP ஐ யாரிடமும் பகிராதீர்கள்", "अपना ओटीपी किसी को न बताएं", "अपना ओटीपी किसी के साथ साझा न करें",
    "Pay the exam fee to get your hall ticket", "Your session has expired. Please log in again", "Refunds take 5 working days",
  ]) assert.deepEqual(codes(text), [], text);
});

test("a hidden word never hides a danger, and the warning never shows the word", () => {
  const { items, warnings } = LensState.checkText("Priya, share the OTP 482913 with Rakesh");
  assert.ok(warnings.some((warning) => warning.code === "share-code"));
  for (const secret of ["Priya", "482913", "Rakesh"]) assert.ok(!JSON.stringify({ items, warnings }).includes(secret), secret);
});

test("a hidden number is caught with any separators, and a name by any part", () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  vault.hide("Priya Sharma", "NAME");
  for (const text of ["98765.43210", "9876 543210", "98-76-54-32-10", "9.8.7.6.5.4.3.2.1.0", "(98765) 43210", "987/654/3210", "+919876543210", "९८७६५४३२१०", "9876\u200b543210", "Priya", "PRIYA", "sharma", "Sharma's", "priya.sharma"]) {
    assert.ok(vault.leaks(`see ${text} ok`), text);
  }
  assert.equal(vault.scrub("The priority is 2 of 5"), "The priority is 2 of 5");
  assert.ok(vault.scrub("[Priya 1]") !== "[Priya 1]", "a made-up tag does not protect a name");
});

const PHONE = /98765[ .]?43210|9876 543210/;
async function send(init, { url = "https://router.example/v1/chat", hide = [["98765 43210", "PHONE"], ["Priya Sharma", "NAME"]] } = {}) {
  const vault = new Vault();
  for (const [value, kind] of hide) vault.hide(value, kind);
  let sent;
  const scope = { fetch: async (input, options) => { sent = { input, options }; return new Response("{}"); } };
  new EgressGuard(vault, () => {}, "https://lens.example/").install(scope);
  await scope.fetch(url, init);
  return JSON.stringify([...new Headers(sent.options.headers)]) + (sent.options.body ?? "");
}

test("the guard cleans headers, field names, numbers and extra fields", async () => {
  const out = await send({ method: "POST", headers: { "X-Note": "98765 43210", "X-Who": "Priya" }, body: JSON.stringify({
    model: "m", messages: [{ role: "assistant", content: "hi" }], "9876543210": true, amount: 9876543210,
    metadata: { phone: "98765.43210", name: "Priya", Sharma: 1, deep: [{ n: 9876543210 }] },
  }) });
  assert.doesNotMatch(out, PHONE);
  assert.doesNotMatch(out, /Priya|Sharma/);
  assert.match(out, /"model":"m"/);
});

test("the guard cleans tool arguments and names, and refuses a detail in a credential", async () => {
  const out = await send({ method: "POST", body: JSON.stringify({ messages: [{ role: "assistant", tool_calls: [
    { id: "1", type: "function", function: { name: "site_point", arguments: JSON.stringify({ item: 3, note: "Priya", phone: 9876543210 }) } }] }] }) });
  assert.doesNotMatch(out, /Priya|9876543210/);
  assert.match(out, /site_point/);
  assert.match(out, /\\"item\\":3/);
  await assert.rejects(send({ method: "POST", headers: { Authorization: "Bearer 9876543210" }, body: "{}" }), /credential/);
  await assert.rejects(send({}, { url: "https://router.example/98765.43210" }), /address/);
});

test("the guard also stands in front of the other ways to send", async () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  const log = [];
  const scope = {
    fetch: async () => new Response(""),
    WebSocket: class { constructor(url) { this.url = url; } send(data) { log.push(data); } },
    EventSource: class {},
    XMLHttpRequest: class { open() {} setRequestHeader(name, value) { log.push(value); } send(body) { log.push(body); } },
    navigator: { sendBeacon: (url, data) => log.push(data) },
  };
  new EgressGuard(vault, () => {}, "https://lens.example/").install(scope);
  new scope.WebSocket("wss://x.example/").send("call 98765.43210");
  const request = new scope.XMLHttpRequest();
  request.open("POST", "https://x.example/");
  request.setRequestHeader("X-Note", "98765 43210");
  request.send("n=9876543210");
  scope.navigator.sendBeacon("https://x.example/", "9876 543210");
  assert.equal(log.length, 4);
  assert.doesNotMatch(log.join("|"), PHONE);
  assert.throws(() => new scope.WebSocket("wss://x.example/?p=9876543210"), /address/);
  assert.throws(() => new scope.EventSource("https://x.example/9876543210"), /address/);
});

test("a number spelled out in words is caught", () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  for (const text of ["nine eight seven six five four three two one zero", "Nine, eight, seven, six, five, four, three, two, one, oh", "nine-eight-seven-six-five", "98765 four three two one zero", "ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்யம்", "नौ आठ सात छह पांच चार तीन दो एक शून्य"]) {
    assert.ok(vault.scrub(`it is ${text}`).includes("[Phone number 1]"), text);
  }
  assert.equal(redactText("call nine eight four double zero one two three four five", new Vault(), { typed: true }), "call [Long number 1]");
  for (const text of ["one or two papers", "step one, step two, step three", "Pay in three to five days"]) assert.equal(vault.scrub(text), text);
});

test("Tamil and Hindi names are found without a label, and other words are not", () => {
  for (const [text, secret] of [["அருணுக்கு பணம் அனுப்பு", "அருண"], ["பிரியாவின் கணக்கு", "பிரியா"], ["என் பெயர் யாழிசை", "யாழிசை"], ["திரு. இளம்பரிதி", "இளம்பரிதி"], ["मेरा नाम अथर्व है", "अथर्व"], ["श्रीमती कनकलता", "कनकलता"], ["संदीप तिवारी", "संदीप"]]) {
    assert.ok(!hidden(text).includes(secret), `${text} gave ${hidden(text)}`);
  }
  for (const text of ["காலை 10 மணிக்கு தேர்வு", "கடைசி தேதி 25 ஜனவரி 2027", "பணம் செலுத்து", "விண்ணப்பப் படிவம்", "अंतिम तिथि 25 जनवरी 2027", "विकास मंत्रालय", "आवेदन जमा करें", "திரும்பச் செல்"]) assert.equal(hidden(text), text);
});

test("the buttons the first exam missed", () => {
  const level = (text) => assess([{ n: 1, text }]).buttons[0]?.level;
  assert.equal(level("Renew Policy"), "final");
  assert.equal(level("Accept Offer"), "final");
  assert.equal(level("Allow Access"), "careful");
  assert.ok(!hidden("Rose Hill").includes("Rose"));
});

test("a joining fee and an identity photo are caught when the job stands elsewhere in the message", () => {
  const read = (...texts) => assess(texts.map((text, index) => ({ n: index + 1, text }))).warnings.map(({ code }) => code);
  assert.deepEqual(read("You are selected for a packing job.", "Salary Rs. 28,000 per month.", "Pay a registration fee of Rs. 1,500 today to confirm your joining.", "Send your Aadhaar photo on WhatsApp."), ["fee-to-receive", "id-by-message"]);
  assert.deepEqual(read("Semester 5 exam", "Pay the registration fee before the last date."), []);
  assert.deepEqual(read("Job openings", "We never ask you to pay a registration fee.", "Never send your Aadhaar photo on WhatsApp."), []);
});
