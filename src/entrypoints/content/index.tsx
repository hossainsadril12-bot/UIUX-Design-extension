import './style.css';
import ReactDOM from 'react-dom/client';
import {
  browser,
  createShadowRootUi,
  defineContentScript,
  type ShadowRootContentScriptUi,
} from '#imports';
import { isToggleMessage } from '@/lib/messages';
import { familiesInEdits, syncFontLinks } from '@/lib/google-fonts';
import { createEditStore } from '@/lib/style-edit';
import { App } from '@/ui/App';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  main(ctx) {
    const edits = createEditStore();
    edits.subscribe(() => syncFontLinks(document, familiesInEdits(edits.list())));
    let ui: ShadowRootContentScriptUi<ReactDOM.Root> | null = null;
    let opening = false;

    const close = () => {
      ui?.remove();
      ui = null;
    };

    const open = async () => {
      opening = true;
      try {
        ui = await createShadowRootUi(ctx, {
          name: 'pixel-lens-ui',
          mode: 'closed',
          position: 'inline',
          anchor: 'body',
          append: 'last',
          onMount(container, _shadow, shadowHost) {
            const root = ReactDOM.createRoot(container);
            root.render(<App host={shadowHost} edits={edits} onClose={close} />);
            return root;
          },
          onRemove(root) {
            root?.unmount();
          },
        });
        ui.mount();
      } finally {
        opening = false;
      }
    };

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (!isToggleMessage(message) || opening) return;
      if (ui) close();
      else void open();
    });
  },
});
