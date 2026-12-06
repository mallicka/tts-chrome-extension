// Passed directly to chrome.scripting.executeScript. Keep this function self-contained.
export function readSelection() {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  if (element?.tagName === 'INPUT' && element.type === 'password') return '';
  if (typeof element?.selectionStart === 'number' && element.selectionStart !== element.selectionEnd) {
    return element.value.slice(element.selectionStart, element.selectionEnd).trim();
  }
  const selection = element?.getRootNode()?.getSelection?.() ?? window.getSelection();
  return selection?.toString().trim() ?? '';
}
