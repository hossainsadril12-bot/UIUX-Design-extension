export interface AppProps {
  host: HTMLElement;
  onClose: () => void;
}

export function App({ onClose }: AppProps) {
  return (
    <div className="pointer-events-auto fixed right-4 top-4 z-[2147483647] rounded-lg bg-neutral-900 p-4 font-sans text-sm text-white">
      Pixel Lens{' '}
      <button type="button" className="underline" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
