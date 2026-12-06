import { expect, it, vi } from 'vitest';
import { createTranslationService } from '../src/translation.js';

it('requests activation for a model download and reuses ready translator sessions', async () => {
  const detect = vi.fn(async () => [{ detectedLanguage: 'es', confidence: 0.98 }]);
  const Detector = { availability: async () => 'downloadable', create: vi.fn(async () => ({ detect })) };
  const translate = vi.fn(async (text) => text === 'Buenos días' ? 'Good morning' : 'Good night');
  const Translator = { availability: async () => 'downloadable', create: vi.fn(async () => ({ translate, destroy() {} })) };
  const service = createTranslationService({ Detector, Translator });
  await expect(service.detect('Buenos días')).rejects.toMatchObject({ code: 'download' });
  expect(Detector.create).not.toHaveBeenCalled();
  await expect(service.detect('Buenos días', true)).resolves.toBe('es');
  await expect(service.translate('Buenos días', 'es', 'en')).rejects.toMatchObject({ code: 'download' });
  await expect(service.translate('Buenos días', 'es', 'en', true)).resolves.toBe('Good morning');
  await expect(service.translate('Buenas noches', 'es', 'en')).resolves.toBe('Good night');
  expect(Translator.create).toHaveBeenCalledTimes(1);
  expect(Translator.create).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: 'es', targetLanguage: 'en' }));
});

it('clears a failed translator creation so the next action can retry', async () => {
  const create = vi.fn().mockRejectedValueOnce(new Error('Download interrupted'))
    .mockResolvedValue({ translate: async () => 'Hello', destroy() {} });
  const service = createTranslationService({ Translator: { availability: async () => 'available', create } });
  await expect(service.translate('Hola', 'es', 'en')).rejects.toThrow('Download interrupted');
  await expect(service.translate('Hola', 'es', 'en')).resolves.toBe('Hello');
});

it('returns selected text unchanged when the languages match', async () => {
  const service = createTranslationService({});
  await expect(service.translate('Hello', 'en', 'en')).resolves.toBe('Hello');
});

it('sends transliterated Roman Urdu through Chrome’s Hindi-to-English pair', async () => {
  const translate = vi.fn(async () => 'This is my younger brother.');
  const availability = vi.fn(async () => 'available');
  const service = createTranslationService({ Translator: {
    availability, create: async () => ({ translate, destroy() {} }),
  } });
  await expect(service.translate('ye meraa chhoTaa bhaaii hai.', 'ur', 'en')).resolves.toBe('This is my younger brother.');
  expect(availability).toHaveBeenCalledWith({ sourceLanguage: 'hi', targetLanguage: 'en' });
  expect(translate).toHaveBeenCalledWith('ये मेरा छोटा भाई है।', expect.any(Object));
  await expect(service.translate('یہ میرا چھوٹا بھائی ہے۔', 'ur', 'en')).rejects.toThrow('Chrome cannot translate Urdu script');
});
