// Transformers.js 3.8.1 treats the size of each partial buffer as the total
// when a response has no Content-Length. Use the browser's buffered read for
// that case, while keeping the upstream streaming path for known sizes.
export function patchTransformersProgress(source) {
  const original = `    const contentLength = response.headers.get('Content-Length');
    if (contentLength === null) {
        console.warn('Unable to determine content-length from response headers. Will expand buffer when needed.')
    }
    let total = parseInt(contentLength ?? '0');`;
  const replacement = `    let total = Number(response.headers.get('Content-Length'));
    const encoding = response.headers.get('Content-Encoding');
    if (!Number.isSafeInteger(total) || total <= 0 || (encoding && encoding !== 'identity')) {
        progress_callback({ progress: null, loaded: 0, total: 0 });
        return new Uint8Array(await response.arrayBuffer());
    }`;
  if (!source.includes(original)) {
    throw new Error('Transformers.js model download code changed. Review the progress patch before building.');
  }
  return source.replace(original, replacement);
}
