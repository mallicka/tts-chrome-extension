import { expect, it } from 'vitest';
import { detectHindustani, prepareHindustani, systemVoiceFor } from '../src/hindustani.js';

it.each([
  ['ye Ali kaa nayaa juutaa hai.', 'یہ علی کا نیا جوتا ہے۔', 'ये अली का नया जूता है।'],
  ['vo merii nayii kitaab hai.', 'وہ میری نئی کتاب ہے۔', 'वो मेरी नई किताब है।'],
  ['ye meraa chhoTaa bhaaii hai.', 'یہ میرا چھوٹا بھائی ہے۔', 'ये मेरा छोटा भाई है।'],
  ['ye merii nayii kitaabeN hai.', 'یہ میری نئی کتابیں ہے۔', 'ये मेरी नई किताबें है।'],
  ['ye Sara kaa naye juute hai.', 'یہ سارا کا نئے جوتے ہے۔', 'ये सारा का नए जूते है।'],
  ['ye merii bahan hai', 'یہ میری بہن ہے', 'ये मेरी बहन है'],
  ['ye merii ammii haiN', 'یہ میری امی ہیں', 'ये मेरी अम्मी हैं'],
])('reads the learner’s exact words and pronunciation markers in %s', (input, urdu, hindi) => {
  expect(detectHindustani(input)).toBe('ur');
  expect(prepareHindustani(input, 'ur')).toBe(urdu);
  expect(prepareHindustani(input, 'hi')).toBe(hindi);
});

it('uses a Hindi page hint for ambiguous Roman Hindustani and leaves English alone', () => {
  expect(detectHindustani('ye merii kitaab hai', 'hi-IN')).toBe('hi');
  expect(detectHindustani('The new book is in my bag.')).toBe('');
  expect(prepareHindustani('यह मेरी किताब है।', 'hi')).toBe('यह मेरी किताब है।');
});

it('prefers a local premium Urdu voice and respects Pakistani Urdu', () => {
  const voices = [
    { lang: 'hi-IN', voiceName: 'Hindi Premium' },
    { lang: 'ur-PK', voiceName: 'Urdu Standard' },
    { lang: 'ur-PK', voiceName: 'Urdu Online', remote: true },
    { lang: 'ur-PK', voiceName: 'Urdu Enhanced' },
  ];
  expect(systemVoiceFor(voices, 'ur').voiceName).toBe('Urdu Enhanced');
  expect(systemVoiceFor([voices[0]], 'ur')).toBeUndefined();
});
