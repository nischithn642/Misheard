/**
 * Step 1 of the trust test: the lines that made-up customers say, with what they really mean.
 * Usage: node trust/lines.ts > lines.json
 */
type Line = { say: string; about: 'place' | 'size' | 'money' | 'name' | 'talk'; means: string | null; set: 'tune' | 'test'; topic: 'homes' | 'trips' | 'medicines' | 'any'; voice: string; speed: number; noise: number };

/** Always the same "random" numbers, so the test can be repeated. */
export function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every second name is used to tune the rules. The others are kept for the test, so the tool is never tuned on what it is tested with.
export const PLACES = ('Andheri,Bandra,Belapur,Bhandup,Bhiwandi,Borivali,Chandivali,Chembur,Dadar,Dahisar,Dombivli,Ghatkopar,Goregaon,Jogeshwari,Juhu,Juinagar,Kalyan,Kamothe,Kandivali,Kharghar,Kurla,' +
  'Lower Parel,Mahim,Malad,Matunga,Manpada,Mira Road,Mulund,Nerul,Panvel,Powai,Sanpada,Thane,Vasai,Vashi,Vikhroli,Virar,Wadala,Worli,Aundh,Balewadi,Baner,Hadapsar,Hinjewadi,Kharadi,Kothrud,Wagholi,Wakad').split(',');
export const TRIPS = ('Udaipur,Munnar,Shimla,Manali,Rishikesh,Darjeeling,Gangtok,Coorg,Ooty,Pondicherry,Hampi,Varanasi,Amritsar,Jodhpur,Jaisalmer,Srinagar,Alleppey,Kodaikanal,Mahabaleshwar,Lonavala,Khajuraho,Kaziranga,Pushkar,Gokarna').split(',');
export const MEDICINES = ('Metformin,Amoxicillin,Azithromycin,Cetirizine,Pantoprazole,Atorvastatin,Losartan,Amlodipine,Omeprazole,Ibuprofen,Telmisartan,Montelukast,Levothyroxine,Rosuvastatin,Clopidogrel,Domperidone,Glimepiride,Ranitidine,Cefixime,Diclofenac').split(',');
const SIZES: [string, string][] = [['one', '1 BHK'], ['two', '2 BHK'], ['three', '3 BHK'], ['four', '4 BHK']];
const MONEY: [string, string][] = [['one crore', '₹1 crore'], ['two crore', '₹2 crore'], ['three crore', '₹3 crore'], ['four crore', '₹4 crore'], ['one point two crore', '₹1.2 crore'], ['one point five crore', '₹1.5 crore'],
  ['two point five crore', '₹2.5 crore'], ['three point five crore', '₹3.5 crore'], ['sixty lakhs', '₹60 lakh'], ['seventy five lakhs', '₹75 lakh'], ['eighty lakhs', '₹80 lakh'], ['ninety lakhs', '₹90 lakh']];

const SAY = {
  place: ['X.', 'X side.', 'I am looking in X.', 'Somewhere near X.', 'X, close to my office.', 'Near X station.', 'I want a home in X, nothing else.', 'My family lives in X, so there only.'],
  size: ['X BHK.', 'A X BHK.', 'I want a X BHK.', 'X BHK is enough for us.', 'We need X BHK.'],
  money: ['X.', 'Around X.', 'My budget is X.', 'Not more than X.', 'We can go up to X.'],
  trips: ['X.', 'We want to go to X.', 'A trip to X.', 'I am thinking about X.', 'X, with my family.', 'Is there a package for X?'],
  medicines: ['X.', 'I need X.', 'I want to order X again.', 'My father takes X.', 'Do you have X?', 'X, two strips.'],
};
const TALK = ['Yes, tell me.', 'Hello?', 'Yes, I can talk now.', 'I saw your ad on Facebook.', 'Can you send me the details on WhatsApp?', 'I am driving right now, but tell me quickly.', 'Okay, that is fine.', 'How far is it from the main road?',
  'Is parking included?', 'My wife will also want to see it.', 'I will come on Sunday.', 'Can somebody call me back in the evening?', 'What is the price?', 'Is there a discount?', 'We are in no hurry.', 'Sorry, can you say that again?',
  'I will talk to my brother and tell you.', 'Yes, that is right.', 'Okay, thank you.', 'Please send me the location.', 'I already spoke to somebody last week.', 'How long will it take?', 'Is it ready now?', 'That is too much for me.',
  'I am a little busy, make it fast.', 'Who gave you my number?', 'Do you have something bigger?', 'Let me think about it.', 'Yes, please go ahead.', 'My office is close to there.', 'Can I pay with a card?', 'Is the weekend possible?'];

export function lines(): Line[] {
  const next = random(7);
  const pick = <T>(from: T[]) => from[Math.floor(next() * from.length)]!;
  const out: Line[] = [];
  const add = (say: string, about: Line['about'], means: string | null, set: Line['set'], topic: Line['topic']) =>
    out.push({ say, about, means, set, topic, voice: pick(['David', 'Zira']), speed: pick([-1, 0, 1, 2, 3]), noise: pick([0.004, 0.01, 0.02]) });
  const names = (list: string[], say: string[], about: Line['about'], topic: Line['topic'], times: number) => list.forEach((name, i) => {
    for (let n = 0; n < times; n++) add(pick(say).replace('X', name), about, name, i % 2 ? 'test' : 'tune', topic);
  });
  names(PLACES, SAY.place, 'place', 'homes', 5);
  names(TRIPS, SAY.trips, 'name', 'trips', 5);
  names(MEDICINES, SAY.medicines, 'name', 'medicines', 5);
  for (const set of ['tune', 'test'] as const) {
    for (const [word, means] of SIZES) for (let n = 0; n < 6; n++) add(pick(SAY.size).replace('X', word), 'size', means, set, 'homes');
    for (const [word, means] of MONEY) for (let n = 0; n < 3; n++) add(pick(SAY.money).replace('X', word), 'money', means, set, 'homes');
  }
  TALK.forEach((say, i) => { for (let n = 0; n < 2; n++) add(say, 'talk', null, i % 2 ? 'test' : 'tune', 'any'); });
  // The same line in the same voice only has to be spoken once.
  return [...new Map(out.map(l => [JSON.stringify(l), l])).values()];
}

if (import.meta.main) console.log(JSON.stringify(lines()));
