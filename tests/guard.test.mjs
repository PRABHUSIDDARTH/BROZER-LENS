import test from "node:test";
import assert from "node:assert/strict";
import { detect, isAadhaar, isCard, isBareLabel } from "../sites/lens/js/guard/detect.js";
import { Vault, siteMatches, valueForms } from "../sites/lens/js/guard/vault.js";
import { EgressGuard, redactText } from "../sites/lens/js/guard/egress.js";

const kinds = (text) => detect(text).map((span) => `${span.kind}:${span.value}`);

test("finds the Indian details the old BROZER redactor missed", () => {
  assert.ok(isAadhaar("234123412346"));
  assert.deepEqual(kinds("Aadhaar 2341 2341 2346"), ["AADHAAR:2341 2341 2346"]);
  assert.deepEqual(kinds("PAN ABCDE1234F"), ["PAN:ABCDE1234F"]);
  assert.deepEqual(kinds("Pay ravi.k@okhdfcbank now"), ["UPI:ravi.k@okhdfcbank"]);
  assert.deepEqual(kinds("Mobile 98765 43210"), ["PHONE:98765 43210"]);
  assert.deepEqual(kinds("+91 98765-43210"), ["PHONE:+91 98765-43210"]);
  assert.deepEqual(kinds("Your OTP is 482913"), ["OTP:482913"]);
  assert.deepEqual(kinds("482913 is your one-time password"), ["OTP:482913"]);
  assert.deepEqual(kinds("DOB: 04/07/2005"), ["BIRTH:04/07/2005"]);
  assert.deepEqual(kinds("A/c No: 50100234567890"), ["NUMBER:50100234567890"]);
  assert.deepEqual(kinds("IFSC HDFC0001234"), ["BANK:HDFC0001234"]);
});

test("a 12-digit number with a wrong check digit is still hidden", () => {
  assert.equal(detect("Aadhaar 2341 2341 2345").length, 1);
});

test("finds emails, cards, keys, names and IDs", () => {
  assert.ok(isCard("4111111111111111"));
  assert.deepEqual(kinds("Card 4111 1111 1111 1111"), ["CARD:4111 1111 1111 1111"]);
  assert.deepEqual(kinds("Email: a.b@mail.example.com"), ["EMAIL:a.b@mail.example.com"]);
  assert.deepEqual(kinds("Name: Meena Ravichandran"), ["NAME:Meena Ravichandran"]);
  assert.deepEqual(kinds("Father's Name Ravichandran K"), ["NAME:Ravichandran K"]);
  assert.deepEqual(kinds("Welcome, Meena R"), ["NAME:Meena R"]);
  assert.deepEqual(kinds("Register No: 21KV0457"), ["ID:21KV0457"]);
  assert.deepEqual(kinds("Password: hunter2!"), ["SECRET:hunter2!"]);
  assert.deepEqual(kinds("https://x.example/?token=abc123def"), ["SECRET:abc123def"]);
  assert.deepEqual(kinds("பெயர்: மீனா"), ["NAME:மீனா"]);
});

test("keeps the words, amounts and dates a visitor needs help with", () => {
  for (const text of [
    "Total payable ₹1,650.00", "Pay by 25 January 2027", "Late fee of Rs. 300 after 25/01/2027",
    "Email us for help", "Dear Student, pay before the last date", "Proceed to pay", "Name must match your ID",
    "Your address is required", "Semester 5, 4 theory papers", "Welcome to the fee portal", "₹1,45,00,000",
  ]) assert.deepEqual(kinds(text), [], text);
});

test("a form label on its own points at the box beside or below it", () => {
  assert.equal(isBareLabel("Mobile number *"), "PHONE");
  assert.equal(isBareLabel("Enter your registered mobile number"), "PHONE");
  assert.equal(isBareLabel("Name (as per 10th marksheet)"), "NAME");
  assert.equal(isBareLabel("31d Gen का नाम"), "NAME");
  assert.equal(isBareLabel("Pay exam fee"), null);
  assert.equal(isBareLabel("Forgot password"), null);
});

test("the same value gets the same tag, and the vault never shows values", () => {
  const vault = new Vault();
  const tag = vault.hide("98765 43210", "PHONE");
  assert.equal(tag, "[Phone number 1]");
  assert.equal(vault.hide("9876543210", "PHONE"), tag);
  assert.equal(vault.hide("91234 56789", "PHONE"), "[Phone number 2]");
  assert.ok(!JSON.stringify([vault, vault.list()]).includes("98765"));
});

test("catches a hidden value however it is written", () => {
  const vault = new Vault();
  vault.hide("Meena.R@example.com", "EMAIL");
  const value = "Meena.R@example.com";
  const disguises = [
    value.toLowerCase(), value.toUpperCase(), encodeURIComponent(value), [...value].reverse().join(""),
    Buffer.from(value).toString("base64"), Buffer.from(`user:${value}:x`).toString("base64"),
    Buffer.from(value).toString("hex"),
  ];
  for (const text of disguises) assert.ok(vault.leaks(`see ${text} ok`), text);
  const phone = new Vault();
  phone.hide("98765 43210", "PHONE");
  assert.ok(phone.leaks("9876543210"));
  assert.ok(valueForms("98765 43210").includes("9876543210"));
});

test("a short value is matched only as a whole word", () => {
  const vault = new Vault();
  vault.hide("12", "MANUAL");
  assert.equal(vault.scrub("2012 has 12 months"), "2012 has [Hidden by you 1] months");
});

test("a value goes only to the site it was allowed on", () => {
  const vault = new Vault();
  const tag = vault.hide("21KV0457", "ID");
  assert.equal(vault.reveal(tag, "https://fees.example/"), null);
  vault.allow(tag, "fees.example");
  assert.equal(vault.reveal(tag, "https://fees.example/pay"), "21KV0457");
  for (const other of ["https://evil.example/", "http://fees.example/", "https://fees.example.evil.test/", "https://x.fees.example/"]) {
    assert.equal(vault.reveal(tag, other), null, other);
  }
  assert.ok(siteMatches("https://a.site.test/", "*.site.test"));
  assert.ok(!siteMatches("https://asite.test/", "*.site.test"));
});

test("the guard cleans typed messages, tool results and disguised copies", async () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  let sent;
  const guard = new EgressGuard(vault);
  const guarded = guard.wrap(async (url, init) => { sent = init; return new Response("{}"); });
  await guarded("https://router.example/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer key" },
    body: JSON.stringify({ model: "m", messages: [
      { role: "system", content: "rules" },
      { role: "user", content: "my aadhaar is 2341 2341 2346 and pan ABCDE1234F" },
      { role: "tool", content: "call 9876543210" },
      { role: "assistant", tool_calls: [{ function: { arguments: JSON.stringify({ q: btoa("98765 43210") }) } }] },
    ] }),
  });
  for (const raw of ["2341 2341 2346", "ABCDE1234F", "9876543210", btoa("98765 43210")]) assert.ok(!sent.body.includes(raw), raw);
  assert.ok(sent.body.includes("[Aadhaar number 1]"));
  assert.equal(sent.headers.Authorization, "Bearer key");
  assert.ok(JSON.parse(sent.body).messages.length === 4);
});

test("the guard refuses what it cannot check", async () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  const guarded = new EgressGuard(vault).wrap(async () => new Response(""));
  await assert.rejects(guarded("https://x.example/?p=9876543210"), /hidden detail/);
  await assert.rejects(guarded("https://x.example/", { method: "POST", body: new Blob(["9876543210"]) }), /could not check/);
});

test("redactText gives readable text back", () => {
  assert.equal(redactText("Name: Meena R", new Vault()), "Name: [Name 1]");
});

test("hiding a common word never changes the request's own fields", async () => {
  const vault = new Vault();
  for (const word of ["user", "function", "website_get_screen", "alibaba"]) vault.hide(word, "MANUAL");
  const body = new EgressGuard(vault).cleanBody(JSON.stringify({
    model: "alibaba/qwen3.8-flash",
    messages: [{ role: "user", content: "the user box" }, { role: "assistant", content: "", tool_calls: [
      { id: "1", type: "function", function: { name: "website_get_screen", arguments: "{}" } }] }],
    tools: [{ type: "function", function: { name: "website_get_screen" } }],
  }), "https://router.example/");
  const data = JSON.parse(body);
  assert.equal(data.model, "alibaba/qwen3.8-flash");
  assert.equal(data.messages[0].role, "user");
  assert.equal(data.messages[0].content, "the [Hidden by you 1] box");
  assert.equal(data.messages[1].tool_calls[0].function.name, "website_get_screen");
  assert.equal(data.tools[0].type, "function");
});

test("a detail typed late is also cleaned from earlier messages", () => {
  const vault = new Vault();
  const body = new EgressGuard(vault).cleanBody(JSON.stringify({ messages: [
    { role: "assistant", content: "You wrote Meena Ravichandran" }, { role: "user", content: "Name: Meena Ravichandran" },
  ] }), "https://router.example/");
  assert.ok(!body.includes("Meena"));
});

test("an uncovered value is no longer hidden", () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  vault.forget("9876543210");
  assert.equal(vault.scrub("98765 43210"), "98765 43210");
});

test("invisible characters do not hide a detail from the guard", () => {
  const vault = new Vault();
  vault.hide("98765 43210", "PHONE");
  assert.ok(vault.leaks("98765\u200b 43210"));
  assert.equal(redactText("Mobile 91234\u200d 56789", new Vault()), "Mobile [Phone number 1]");
});
