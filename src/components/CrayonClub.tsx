import { useEffect, useState } from 'react';

export function CrayonClub() {
  const [status, setStatus] = useState(() => navigator.onLine ? 'loading' : 'offline');

  useEffect(() => {
    // Wait for a connection at launch, but keep an open drawing intact if it drops.
    if (status !== 'offline') return;
    const open = () => setStatus('loading');
    window.addEventListener('online', open);
    return () => window.removeEventListener('online', open);
  }, [status]);

  return <>
    {status !== 'ready' && <p role="status">{status === 'offline'
      ? 'Connect to the internet to open Crayon Club.'
      : 'Opening Crayon Club…'}</p>}
    {status !== 'offline' && <iframe
      title="Crayon Club"
      src="https://crayonclub.vivaciousmatch.chatgpt.site/#"
      sandbox="allow-scripts allow-same-origin allow-downloads allow-modals"
      referrerPolicy="no-referrer"
      onLoad={() => setStatus('ready')}
    />}
  </>;
}
