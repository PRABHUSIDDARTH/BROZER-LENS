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
download downloads downloaded uploads uploaded uploading reupload pdf jpg jpeg png gif doc docx xls xlsx csv zip html faq faqs helpdesk helpline landline chatbot livechat popup checkbox dropdown toolbar screenshot screenshots selfie livestream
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
abbey amber angel april art august aurora basil bill bishop blossom brook brooks brown bell berry buck carol carter chester charity cooper chase chance christian clay cliff crystal daisy dale dawn dean diamond drew earl eve faith fern fisher ford forest foster frank gene gale glen grace grant gray green guy hardy harmony hart hill ball baker bird bush butler cole cook knight reed wright harry hazel heath heather holly hope hunter iris ivy jack jan jade jasmine jay jean jewel joy june khan king lake lance lane laurel lily major marina marine mark martin mason max may melody mercy merry miles min misty olive opal page paris parish parker patience pearl penny pierce poppy porter price prince rain raj ram ray rich ridge river rob robin roman royal rocky rose rosemary rowan ruby rusty sage sandy savannah scarlet sharp shah singh skip sky smith snow stone storm summer sunny swift tanner taylor tiger trinity turner victor viola violet wade walker ward west white will willow winter wolf wood woods young
`.split(/\s+/).filter(Boolean));

/** Names of services that Lens can ask, which are public. */
export const PUBLIC_NAMES = ["Kaveri Valley College", "BROZER Lens", "Nijama"];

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
const TAMIL_NAMES = new Set("அகமது அகல்யா அகிலா அசோகன் அசோக் அஞ்சலி அனிதா அன்பு அபிநயா அபிராமி அப்துல் அமலா அமுதா அய்யப்பன் அரவிந்த் அருண் அர்ச்சனா அலமேலு அழகர் அழகு ஆதித்யா ஆனந்த் ஆர்த்தி ஆறுமுகம் ஆஷா இசக்கி இந்திரா இப்ராஹிம் இலக்கியா இளங்கோ இளவரசன் ஈஸ்வரி உதயகுமார் உமா எழிலரசி ஐஸ்வர்யா கணேசன் கணேஷ் கண்ணன் கதிரவன் கதிரேசன் கதிர் கமலா கருணாகரன் கருப்பசாமி கலைச்செல்வி கலைவாணி கல்பனா கவிதா கவின் கஸ்தூரி காமாட்சி காயத்ரி கார்த்திக் காளிமுத்து காவியா காவ்யா கிருத்திகா கிருஷ்ணன் கிருஷ்ணமூர்த்தி கிருஷ்ணவேணி கீதா குணசேகரன் குப்புசாமி குமரன் குமரேசன் குமார் கெளதம் கோகுல் கோபால் கோபி கோமதி கோவிந்தன் கௌசல்யா கௌதம் சக்திவேல் சங்கர் சங்கீதா சசிகலா சசிகுமார் சண்முகம் சதீஷ் சத்யா சந்திரசேகர் சந்திரன் சந்திரா சந்தோஷ் சபரி சரண்யா சரவணன் சரஸ்வதி சாந்தி சாமிநாதன் சாரதா சித்தார்த் சித்ரா சிந்து சிவகுமார் சிவசங்கரி சிவராமன் சிவா சுகன்யா சுசித் சுஜாதா சுதா சுதாகர் சுந்தர் சுபா சுப்பிரமணியன் சுப்ரமணி சுமதி சுரேஷ் சூர்யா செந்தில் செல்லம்மாள் செல்வம் செல்வராஜ் சேகர் சேதுபதி ஜனனி ஜானகி ஜீவா ஜெகதீஷ் ஜெயக்குமார் ஜெயந்தி ஜெயராமன் ஜெயலட்சுமி ஜெயா ஜோசப் ஜோதி ஞானசேகரன் தங்கம் தங்கராஜ் தனலட்சுமி தமயந்தி தமிழரசன் தமிழரசி தமிழ்செல்வி தாமோதரன் தினேஷ் திவ்யா தீபா துரைசாமி துர்கா தேன்மொழி தேவி நடராஜன் நந்தகுமார் நந்தினி நரேஷ் நவீன் நாகராஜன் நாகராஜ் நாராயணன் நிதிஷ் நித்யா நிர்மலா நிவேதா பத்மா பத்மாவதி பரமசிவம் பரமேஸ்வரி பழனி பழனிசாமி பவித்ரா பாக்யலட்சுமி பாண்டியன் பாத்திமா பார்த்திபன் பார்வதி பாலமுருகன் பாலா பாலாஜி பாலு பாஸ்கரன் பாஸ்கர் பிரகாஷ் பிரசாத் பிரபு பிரவீணா பிரவீன் பிரியங்கா பிரியா பிரேமா புவனா பூங்கொடி பூர்ணிமா பெருமாள் பொன்னுசாமி மகாலட்சுமி மகேஷ் மகேஸ்வரி மணிகண்டன் மணிமேகலை மதன் மதுமிதா மரியா மாரிமுத்து மாரியப்பன் மாலதி மீனா மீனாகுமாரி மீனாட்சி முகமது முத்து முத்துக்குமார் முத்துலட்சுமி முனியசாமி முருகன் முருகேசன் முஹம்மது மைதிலி மோகனா மோகன் யமுனா யாழினி யுவராஜ் ரகு ரஞ்சனி ரஞ்சித் ரமேஷ் ரம்யா ரவி ரவிக்குமார் ரவிச்சந்திரன் ராகவன் ராகுல் ராஜன் ராஜலட்சுமி ராஜா ராஜேந்திரன் ராஜேஷ் ராஜேஸ்வரி ராஜ்குமார் ராணி ராதா ராமகிருஷ்ணன் ராமசாமி ராமச்சந்திரன் ராமன் ராமலிங்கம் ராமு ரேகா ரேணுகா ரேவதி ரோகிணி ரோஜா லட்சுமி லதா லாவண்யா லீலாவதி லோகேஷ் வசந்தா வசந்தி வசந்த் வடிவேல் வனிதா வள்ளி வாசு வாசுதேவன் விக்னேஷ் விஜயகுமார் விஜயலட்சுமி விஜயா விஜய் வித்யா வினோத் விமலா வெங்கடேசன் வெங்கடேஷ் வேலு வேல்முருகன் வைஷ்ணவி ஷங்கர் ஷாலினி ஸ்டாலின் ஸ்ரீ ஸ்ரீதர் ஸ்ரீராம் ஸ்ரீவித்யா ஸ்ருதி ஸ்வாதி ஹரி ஹரிணி ஹேமலதா ஹேமா".split(" "));
const HINDI_NAMES = new Set("अंकित अंकिता अंजलि अंजू अंसारी अक्षय अग्रवाल अजय अजित अनामिका अनिल अनीता अनुज अनुराग अनुराधा अन्नपूर्णा अब्दुल अभय अभिनव अभिषेक अमन अमर अमित अमृता अरविंद अरुण अर्चना अर्जुन अलका अवधेश अविनाश अशोक अहमद आकाश आदित्य आनंद आयशा आरती आलोक इमरान इरफान ईश्वर उमा उमेश उषा ऋतु ऋषि एकता ओमप्रकाश कमल कमला करण कल्पना कविता काजल कामिनी किरण किशन किशोर कुंदन कुमार कुलदीप कुशवाहा कुसुम कृष्णा कैलाश कौशल्या खान खुशबू गणेश गायत्री गिरीश गीता गुप्ता गोपाल गोविंद गौरव गौरी चंदन चंद्रशेखर चांदनी चौधरी चौबे चौहान जगदीश जयंत जया जयेश जितेंद्र जीतेंद्र जैन जोशी ज्योति झा ठाकुर तनु तरुण तिवारी तुलसी त्रिपाठी दिनेश दिलीप दिव्या दीपक दीपा दुबे दुर्गा देवी देवेंद्र देशमुख धर्मेंद्र धीरज नंदिनी नरेंद्र नरेश नवीन नसीम नायर निखिल नितिन निधि निर्मला निशा नीतू नीरज नीलम नूतन नेहा पंकज पटेल पल्लवी पवन पांडे पाटिल पाठक पाण्डेय पायल पार्वती पुष्पा पूजा पूनम प्रकाश प्रतिभा प्रदीप प्रमोद प्रवीण प्रशांत प्रियंका प्रिया प्रीति फातिमा बंसल बबलू बबीता बलराम बिमला बृजेश भट्ट भरत भारती भावना भूपेंद्र मंजू मधु मनीष मनीषा मनोज ममता महेंद्र महेश माधुरी मालती मित्तल मिश्रा मीना मुकेश मुन्नी मुरली मेघा मेहता मोहन मोहम्मद मौर्य यश यादव योगेश रंजना रजनी रजनीश रमेश रवि रश्मि राकेश राज राजकुमार राजीव राजू राजेंद्र राजेश राठौर राधा राम रामू रामेश्वर राव रावत राहुल रितु रीता रीना रुबीना रूपा रेखा रेड्डी रोशनी रोहित लक्ष्मी लता ललित ललिता वंदना वर्मा वर्षा वसीम विक्रम विजय विनीत विनीता विनोद विमला विवेक विशाल वीरेंद्र वैशाली शंकर शकुंतला शबाना शर्मा शशि शांति शालिनी शिल्पा शिव शिवानी शुक्ला शुभम शेख शेखर श्याम श्रीवास्तव श्वेता संगीता संजय संतोष संदीप सक्सेना सचिन समीर सरिता सरोज साक्षी सागर सावित्री सिंह सिद्धार्थ सिन्हा सीता सुजाता सुधा सुधीर सुनीता सुनील सुभाष सुमन सुमित सुरेश सुशील सुषमा सूरज सोनम सोनिया सोनी सोनू सौरभ स्नेहा स्वाति हरि हरीश हर्ष हिमांशु हुसैन हेमंत".split(" "));

/** Endings that Tamil joins to a name: Arun-ukku is "to Arun". */
const TAMIL_ENDINGS = ["ுக்கு", "ின்", "ிடம்", "ுடன்", "ால்", "ும்", "ை", "வுக்கு", "வின்", "விடம்", "வுடன்", "வும்", "வை", "க்கு", "யின்", "யிடம்", "யுடன்", "யை", "யும்", "ைப்", "வைப்"];

/** True for a common name written in Tamil or Hindi letters, with or without an ending. */
export function isLocalName(word) {
  if (TAMIL_NAMES.has(word) || HINDI_NAMES.has(word)) return true;
  return TAMIL_ENDINGS.some((ending) => {
    if (!word.endsWith(ending)) return false;
    const stem = word.slice(0, -ending.length);
    return stem.length > 1 && (TAMIL_NAMES.has(stem) || TAMIL_NAMES.has(`${stem}்`));
  });
}
