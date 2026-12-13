/**
 * Saves text as a file with a Blob and an object URL: nothing is sent over the network.
 * The link is placed in `container` (the panel), clicked, and removed; the URL is freed a
 * second later, after the browser has started the download.
 */
export function downloadText(filename: string, text: string, mime: string, container: Node = document.body): void {
  // eslint-disable-next-line no-control-regex
  const safeName = filename.replace(/[/\\\u0000-\u001f\u007f]/g, '-') || 'download.txt';
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const doc = container.ownerDocument ?? document;
  const link = doc.createElement('a');
  try {
    link.href = url;
    link.download = safeName;
    link.rel = 'noopener';
    link.style.display = 'none';
    container.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
