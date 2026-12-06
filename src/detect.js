export async function detectWithChrome(text, hint) {
  const result = await chrome.i18n.detectLanguage(text).catch(() => null);
  const top = result?.languages?.find(({ language }) => language !== 'und');
  if (top && result.isReliable) return top.language;
  if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(text)) return 'ja';
  if (/\p{Script=Hangul}/u.test(text)) return 'ko';
  if (hint && /\p{Script=Han}/u.test(text) && /^(ja|zh)(-|$)/i.test(hint)) return hint;
  if (/\p{Script=Han}/u.test(text)) return 'zh';
  return hint || top?.language || '';
}
