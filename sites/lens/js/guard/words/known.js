// Which words are ordinary. A word that is not ordinary may be somebody's name or town, so
// it is hidden until the visitor says it is safe.
import { ENGLISH } from "./english.js";

function unpack(packed) {
  const words = new Set();
  let last = "";
  for (const [, shared, rest] of packed.matchAll(/([0-9A-Z])([a-z]*)/g)) {
    last = last.slice(0, parseInt(shared, 36)) + rest;
    words.add(last);
  }
  return words;
}

const WORDS = unpack(ENGLISH);

/** Words a screen uses that a general list of English leaves out. No people and no towns. */
const EXTRA = `
january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun
app apps website websites homepage online offline login logins logout signup username usernames password passwords passcode email emails sms otp otps pin pins url urls captcha wifi bluetooth
download downloads downloaded uploads uploaded uploading reupload pdf jpg jpeg png gif doc docx xls xlsx csv zip html faq faqs helpdesk helpline chatbot livechat popup checkbox dropdown toolbar screenshot screenshots selfie livestream
upi qr atm cvv kyc ekyc gst gstin tds emi emis neft rtgs imps ifsc micr nach upfront cashback autopay autodebit netbanking bhim rupay debit lakh lakhs crore crores inr rs usd fd rd ppf epf uan nps sip demat lic cibil itr challan challans
pincode pincodes postcode aadhaar aadhar pan uid uidai dob epic voter ration nsp otr digilocker mparivahan umang irctc pnr tatkal rto dl rc puc fastag fir rti csc eid
ssc hsc cbse icse ugc aicte nta jee neet gate cat clat cuet upsc tnpsc rrb ibps nptel swayam cgpa gpa sgpa hod btech mtech bsc msc bcom mcom bca mca mba mbbs phd diploma polytechnic arrear arrears revaluation hostel hostels syllabus timetable timetables bonafide marksheet marksheets semesters viva practicals
sc st obc ebc dnt bc mbc ews pwd oc
google android ios iphone ipad windows mac linux chrome firefox safari edge whatsapp telegram facebook instagram youtube twitter linkedin gmail outlook microsoft apple amazon flipkart paytm phonepe gpay swiggy zomato uber ola netflix spotify truecaller playstore
sbi hdfc icici axis kotak canara npci rbi visa mastercard razorpay billdesk
india indian indians english hindi tamil telugu kannada malayalam marathi bengali gujarati punjabi urdu govt ministry panchayat taluk tehsil lok sabha
ok okay hi hello id ids no nos ref eg ie etc vs am pm hr hrs min mins sec secs kb mb gb kg km cm mm ml max approx qty amt tel ph ext dept reg regd std pvt ltd inc llp co com org net gov edu nic www http https mr mrs ms dr sir madam prof
prepaid postpaid recharge recharges broadband sim esim signin preview unsubscribe unsubscribed checkout wishlist addon addons onboarding biometric biometrics geolocation timestamp metadata admin admins dashboard dashboards backend frontend config inbox covid cowin internet web blog vlog podcast ebook smartphone smartphones laptop laptops tablet
unread resend resent retry reschedule rescheduled autofill opt preorder prebook ebill eticket whitelist blacklist todo realtime multi non pre re un sub co
authenticator authenticators authentication auth api apis json storefront storefronts workflow workflows sidebar navbar thumbnail thumbnails setup shortcuts sku skus barcode barcodes inbound outbound promotional plugin plugins timeline timelines timeout timeouts changelog backorder backorders deactivate deactivated oversized spam async sync synced syncs iso prev excl incl misc demo demos browser browsers paywall standalone deductible multilingual docs dataset datasets benchmark cleanup signin callback toggle toggles tooltip placeholder placeholders dropdowns scrollable clickable sortable resizable fullscreen login username sitemap copyright trademark disclaimer grievance ombudsman nodal
nationality domicile sibling siblings spouse nominee nominees payee payer remitter beneficiary beneficiaries drawee cheque cheques overdraft moratorium foreclosure prepayment disbursal disbursed disbursement reimbursement reimbursements invoice invoices ledger debit debited credited refundable remittance remittances fintech wallet wallets insurer insured insurance premium premiums deductibles tele teleconsultation outpatient inpatient diagnostics
postgraduate undergraduate internships externship transcript transcripts syllabi elective electives invigilator proctored proctoring attested notarised notarized affidavit affidavits gazetted turnstile concession concessions sleeper berth berths boarding quota
brozer lens cruse ai chatgpt gemini claude github openai
`;
for (const word of EXTRA.split(/\s+/)) if (word) WORDS.add(word);

/** English words that on a screen are nearly always a person or a town. */
const NAMES_FIRST = new Set("sameer maria peter martin mike lee warren derrick lester chester bob nick matt frances sally sue patty ken sherry gill lynch wellington erode sterling miller muller earnest garland".split(" "));

/** Ordinary words that are also first or last names. Beside a name, they are part of it. */
const ALSO_NAMES = new Set(`
abbey amber angel april art august aurora basil bill bishop blossom brook brooks brown bell berry buck carol carter chester charity cooper chase chance christian clay cliff crystal daisy dale dawn dean diamond drew earl eve faith fern fisher ford forest foster frank gene gale glen grace grant gray green guy hardy harmony hart harry hazel heath heather holly hope hunter iris ivy jack jan jade jasmine jay jean jewel joy june khan king lake lance lane laurel lily major marina marine mark martin mason max may melody mercy merry miles min misty olive opal page paris parish parker patience pearl penny pierce poppy porter price prince rain raj ram ray rich ridge river rob robin roman royal rocky rose rosemary rowan ruby rusty sage sandy savannah scarlet sharp shah singh skip sky smith snow stone storm summer sunny swift tanner taylor tiger trinity turner victor viola violet wade walker ward west white will willow winter wolf wood woods young
`.split(/\s+/).filter(Boolean));

/** Names of services that Lens can ask, which are public. */
export const PUBLIC_NAMES = ["Kaveri Valley College", "BROZER Lens"];

/** True for a word that says nothing about who the visitor is. */
export function isOrdinary(word) {
  const plain = word.toLowerCase().replace(/[’']/g, "'").replace(/n't$|'(?:s|re|ve|ll|d|m)$/, "").replace(/'/g, "");
  if (["ca", "wo", "sha", "i", "o"].includes(plain)) return true; // can't, won't, shan't, I'm
  if (NAMES_FIRST.has(plain)) return false;
  if (plain.length < 3 || WORDS.has(plain)) return true;
  if (plain.includes("-")) return plain.split("-").every((part) => part.length < 3 || isOrdinary(part));
  // "Resubmitted" and "logins" follow from words that are in the list.
  for (const [ending, instead] of [["s", ""], ["es", ""], ["ed", ""], ["ed", "e"], ["ing", ""], ["ing", "e"], ["ly", ""], ["er", ""], ["ies", "y"], ["able", ""], ["able", "e"]]) {
    if (plain.length > ending.length + 3 && plain.endsWith(ending) && WORDS.has(plain.slice(0, -ending.length) + instead)) return true;
  }
  const stem = plain.replace(/^(?:re|un|non|pre|sub|multi|auto)/, "");
  return stem !== plain && stem.length > 4 && isOrdinary(stem);
}

export const isAlsoName = (word) => ALSO_NAMES.has(word.toLowerCase());

/** Common first and last names in Tamil and Hindi letters, where there is no word list to compare with. */
export const LOCAL_NAMES = new Set(`
அருண் அனிதா அஞ்சலி அசோக் அன்பு அகிலா அபிநயா அமுதா ஆனந்த் ஆர்த்தி இளங்கோ இந்திரா ஈஸ்வரி உமா கண்ணன் கணேசன் கணேஷ் கவிதா கவின் கார்த்திக் காயத்ரி கிருஷ்ணன் கீதா குமார் கோபால் கோபி சங்கர் சங்கீதா சண்முகம் சத்யா சந்தோஷ் சரவணன் சரண்யா சிவா சிவகுமார் சுகன்யா சுந்தர் சுப்பிரமணியன் சுமதி சுரேஷ் சுதா செந்தில் செல்வம் செல்வி செல்வராஜ் தமிழ்செல்வி தினேஷ் திவ்யா தீபா தேவி நவீன் நந்தினி நித்யா பழனி பாலா பாலமுருகன் பிரபு பிரியா பிரகாஷ் புவனா மணி மணிகண்டன் மகேஷ் மகேஸ்வரி மாலதி மீனா மீனாட்சி முருகன் முருகேசன் மோகன் யுவராஜ் ரமேஷ் ரவி ராஜா ராஜேஷ் ராஜேஸ்வரி ராதா ராமன் ராமசாமி ராமு ராணி ரேவதி லட்சுமி லதா லோகேஷ் வசந்த் வள்ளி விக்னேஷ் விஜய் விஜயா வித்யா வினோத் வேலு ஜெயா ஜோதி ஹரி ஹரிணி ஸ்ரீதர் ஸ்ரீ
अजय अनिल अनीता अमित अर्जुन अशोक आरती आशा आकाश कविता किरण कुमार कृष्णा गीता गुप्ता गौरव चौहान जोशी ज्योति दीपक दीपा देवी नेहा निशा पंकज पटेल पांडे पूजा प्रकाश प्रिया प्रीति बबीता भारती मनोज महेश मीना मिश्रा मोहन मोहम्मद यादव रमेश रवि राकेश राज राजेश राधा राम राहुल रीता रेखा रोहित लक्ष्मी वर्मा विकास विजय विनोद शर्मा शिव श्याम संजय संगीता सचिन सिंह सीता सुनीता सुनील सुरेश सोनू हरि
`.split(/\s+/).filter(Boolean));
