import { languageBase } from './settings.js';

// Frequent irregular spellings in informal Roman Urdu and Hindi. Transliterating
// these as whole words preserves vowel length and nasalization across variants.
const lexicon = new Map([
  ['ye yeh', 'یہ', 'ये'], ['vo woh wo vah', 'وہ', 'वो'],
  ['hai', 'ہے', 'है'], ['hain haiñ hein', 'ہیں', 'हैं'], ['ho', 'ہو', 'हो'],
  ['huun hoon hun', 'ہوں', 'हूँ'], ['tha thaa', 'تھا', 'था'], ['thi thii', 'تھی', 'थी'],
  ['mera meraa', 'میرا', 'मेरा'], ['meri merii', 'میری', 'मेरी'], ['mere', 'میرے', 'मेरे'],
  ['tera teraa', 'تیرا', 'तेरा'], ['teri terii', 'تیری', 'तेरी'], ['tere', 'تیرے', 'तेरे'],
  ['tum', 'تم', 'तुम'], ['aap ap', 'آپ', 'आप'], ['hum ham', 'ہم', 'हम'],
  ['mein main maiñ', 'میں', 'मैं'], ['mujhe', 'مجھے', 'मुझे'], ['apna apnaa', 'اپنا', 'अपना'],
  ['ka kaa', 'کا', 'का'], ['ki kii', 'کی', 'की'], ['ke', 'کے', 'के'],
  ['ko', 'کو', 'को'], ['se', 'سے', 'से'], ['par per', 'پر', 'पर'],
  ['aur', 'اور', 'और'], ['lekin', 'لیکن', 'लेकिन'], ['agar', 'اگر', 'अगर'],
  ['nahin nahi nahii nahiin', 'نہیں', 'नहीं'], ['haan han', 'ہاں', 'हाँ'],
  ['kya kia kyaa', 'کیا', 'क्या'], ['kaise kaisay', 'کیسے', 'कैसे'], ['kaisa kaisaa', 'کیسا', 'कैसा'],
  ['kyun kyon', 'کیوں', 'क्यों'], ['kab', 'کب', 'कब'], ['kahan kahaan', 'کہاں', 'कहाँ'],
  ['naya nayaa', 'نیا', 'नया'], ['nayi nayii nai naii', 'نئی', 'नई'], ['naye', 'نئے', 'नए'],
  ['kitab kitaab', 'کتاب', 'किताब'], ['kitaben kitaaben kitaabein', 'کتابیں', 'किताबें'],
  ['juta jutaa joota juuta juutaa', 'جوتا', 'जूता'], ['jute joote juute', 'جوتے', 'जूते'],
  ['chota chhota chotaa chhotaa', 'چھوٹا', 'छोटा'], ['choti chhoti chotii chhotii', 'چھوٹی', 'छोटी'],
  ['bhai bhaai bhaaii', 'بھائی', 'भाई'], ['bahan behen behan bahen', 'بہن', 'बहन'],
  ['ammi ammii', 'امی', 'अम्मी'], ['abba abbaa', 'ابا', 'अब्बा'],
  ['ali', 'علی', 'अली'], ['sara saaraa', 'سارا', 'सारा'],
  ['shukriya shukriyaa', 'شکریہ', 'शुक्रिया'], ['theek thik', 'ٹھیک', 'ठीक'],
  ['acha achha achchha achchhaa', 'اچھا', 'अच्छा'], ['bohat bahut bohut', 'بہت', 'बहुत'],
  ['ghar', 'گھر', 'घर'], ['kal', 'کل', 'कल'], ['aaj', 'آج', 'आज'],
  ['pani paani', 'پانی', 'पानी'], ['khana khaana', 'کھانا', 'खाना'],
  ['dost', 'دوست', 'दोस्त'], ['khush', 'خوش', 'ख़ुश'],
  ['salam salaam', 'سلام', 'सलाम'], ['namaste', 'نمستے', 'नमस्ते'],
].flatMap(([variants, urdu, hindi]) => variants.split(' ').map((word) => [word, { ur: urdu, hi: hindi }])));

const commonMarkers = new Set(('ye yeh vo woh wo hai hain haiñ hein huun hoon hun mera meraa meri merii mere ' +
  'tera teraa teri terii aap mujhe tum kii kaa kya kyaa kaise kaisa kaisay kyun nahin nahi nahiin').split(' '));
const spanishOrEnglishOverlap = new Set(['ali', 'sara', 'main', 'me', 'par', 'per', 'se', 'ho', 'tha', 'kia']);
const romanWords = /[a-zāīūṭḍṛṇñ]+/giu;

export function isRomanHindustani(text) {
  return /\p{Script=Latin}/u.test(text) && !/\p{Script=Arabic}|\p{Script=Devanagari}/u.test(text);
}

export function detectHindustani(text, hint) {
  if (/[ٹڈڑںےھ]/u.test(text) || /(?:^|\s)(?:ہے|ہیں|یہ|وہ|کے|میں)(?=\s|[۔،؟.!?]|$)/u.test(text)) return 'ur';
  if (!isRomanHindustani(text)) return '';
  const words = text.toLowerCase().match(romanWords) ?? [];
  const recognized = words.filter((word) => lexicon.has(word)).length;
  const markers = words.filter((word) => commonMarkers.has(word)).length;
  const distinctive = words.filter((word) =>
    lexicon.has(word) && !commonMarkers.has(word) && !spanishOrEnglishOverlap.has(word)).length;
  const preferred = languageBase(hint);
  if (words.length >= 2 && recognized / words.length >= 0.5 &&
      (markers >= 2 || (markers >= 1 && distinctive >= 1) ||
        (distinctive >= 2 && ['ur', 'hi'].includes(preferred)))) {
    return preferred === 'hi' ? 'hi' : 'ur';
  }
  return '';
}

const vowels = {
  aa: ['आ', 'ा', 'آ', 'ا'], ai: ['ऐ', 'ै', 'اے', 'ے'], au: ['औ', 'ौ', 'او', 'و'],
  ii: ['ई', 'ी', 'ای', 'ی'], ee: ['ई', 'ी', 'ای', 'ی'], uu: ['ऊ', 'ू', 'او', 'و'],
  oo: ['ऊ', 'ू', 'او', 'و'], a: ['अ', '', 'ا', ''], e: ['ए', 'े', 'اے', 'ے'],
  i: ['इ', 'ि', 'اِ', 'ِ'], o: ['ओ', 'ो', 'او', 'و'], u: ['उ', 'ु', 'اُ', 'ُ'],
};

const consonants = {
  chh: ['छ', 'چھ'], kh: ['ख', 'کھ'], gh: ['घ', 'گھ'], ch: ['च', 'چ'],
  jh: ['झ', 'جھ'], Th: ['ठ', 'ٹھ'], Dh: ['ढ', 'ڈھ'], th: ['थ', 'تھ'],
  dh: ['ध', 'دھ'], ph: ['फ', 'پھ'], bh: ['भ', 'بھ'], sh: ['श', 'ش'],
  T: ['ट', 'ٹ'], D: ['ड', 'ڈ'], R: ['ड़', 'ڑ'], k: ['क', 'ک'], g: ['ग', 'گ'],
  c: ['क', 'ک'], j: ['ज', 'ج'], t: ['त', 'ت'], d: ['द', 'د'], p: ['प', 'پ'],
  b: ['ब', 'ب'], m: ['म', 'م'], n: ['न', 'ن'], y: ['य', 'ی'], r: ['र', 'ر'],
  l: ['ल', 'ل'], v: ['व', 'و'], w: ['व', 'و'], s: ['स', 'س'], h: ['ह', 'ہ'],
  f: ['फ़', 'ف'], z: ['ज़', 'ز'], q: ['क़', 'ق'], x: ['ख़', 'خ'],
};

function transliterateWord(word, language) {
  const match = lexicon.get(word.toLowerCase());
  if (match) return match[language];
  const normalized = (word[0].toLowerCase() + word.slice(1))
    .replaceAll('ā', 'aa').replaceAll('ī', 'ii').replaceAll('ū', 'uu')
    .replaceAll('ṭ', 'T').replaceAll('ḍ', 'D').replaceAll('ṛ', 'R').replace(/[ṇñ]/g, 'N');
  const tokens = normalized.match(/chh|kh|gh|ch|jh|Th|Dh|th|dh|ph|bh|sh|aa|ai|au|ii|ee|uu|oo|./g);
  let result = '';
  let followsConsonant = false;
  for (const token of tokens) {
    const vowel = vowels[token];
    const consonant = consonants[token];
    if (vowel) {
      result += vowel[(language === 'ur' ? 2 : 0) + Number(followsConsonant)];
    } else if (consonant) {
      if (followsConsonant && language === 'hi') result += '्';
      result += consonant[language === 'ur' ? 1 : 0];
    } else if (token === 'N') {
      result += language === 'ur' ? 'ں' : 'ं';
    } else {
      return word;
    }
    followsConsonant = Boolean(consonant);
  }
  return result;
}

export function prepareHindustani(text, language) {
  if (!isRomanHindustani(text)) return text;
  const output = text.replace(romanWords, (word) => transliterateWord(word, language));
  return output.replace(/\.(?=\s|$)/g, language === 'ur' ? '۔' : '।');
}

export function isEnhancedVoice(voice) {
  return /\b(premium|enhanced|natural|neural|wavenet|studio)\b/i.test(voice.voiceName);
}

export function systemVoiceFor(voices, language) {
  const base = languageBase(language);
  const locale = language.includes('-') ? language.toLowerCase() : { ur: 'ur-pk', hi: 'hi-in' }[base];
  const score = (voice) => 4 * Number(isEnhancedVoice(voice)) +
    2 * Number(voice.lang.toLowerCase() === locale) + Number(Boolean(voice.eventTypes?.includes('end')));
  return voices.filter((voice) => !voice.remote && languageBase(voice.lang) === base)
    .sort((a, b) => score(b) - score(a))[0];
}
