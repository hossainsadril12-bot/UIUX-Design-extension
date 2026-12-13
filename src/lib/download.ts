/**
 * Saves text as a file with a Blob and an object URL: nothing is sent over the network.
 * The link is placed in `container` (the panel), clicked, and removed; the URL is freed a
 * second later, after the browser has started the download.
 */
export function downloadText(filename: string, text: string, mime: string, container: Node = document.body): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const doc = container.ownerDocument ?? document;
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  container.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
