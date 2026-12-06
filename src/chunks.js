export function* speechChunks(text, locale) {
  const sentences = new Intl.Segmenter(locale, { granularity: 'sentence' });
  const words = new Intl.Segmenter(locale, { granularity: 'word' });
  for (const { segment: sentence } of sentences.segment(text)) {
    let chunk = '';
    for (const { segment: word } of words.segment(sentence)) {
      for (const part of word.match(/[\s\S]{1,160}/gu) ?? []) {
        if (chunk.length + part.length > 160 && chunk.trim()) {
          yield chunk.trim();
          chunk = '';
        }
        chunk += part;
      }
    }
    if (chunk.trim()) yield chunk.trim();
  }
}
