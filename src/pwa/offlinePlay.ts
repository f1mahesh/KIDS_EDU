export interface OfflineStatus {
  ready: boolean;
  bytes: number | null;
}

export interface OfflineProgress {
  received: number;
  total: number;
}

type Command = 'offline-status' | 'offline-download' | 'offline-update';
type Reply = ({ type: 'result' } & OfflineStatus) |
  ({ type: 'progress' } & OfflineProgress) |
  { type: 'error'; message: string };

export async function offlineCommand(
  type: Command,
  onProgress?: (progress: OfflineProgress) => void
): Promise<OfflineStatus> {
  const registration = await navigator.serviceWorker?.getRegistration();
  const worker = registration?.active;
  if (!worker) throw new Error('Open the published app online and try again.');

  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const fail = () => finish(() => reject(new Error('PlaySpark could not finish. Reload and try again.')));
    let timeout = window.setTimeout(fail, 20000);

    function finish(callback: () => void) {
      window.clearTimeout(timeout);
      channel.port1.close();
      callback();
    }

    channel.port1.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'progress') {
        window.clearTimeout(timeout);
        timeout = window.setTimeout(fail, 100000);
        onProgress?.(data);
      } else if (data.type === 'result') {
        finish(() => resolve(data));
      } else {
        finish(() => reject(new Error(data.message)));
      }
    };
    try {
      worker.postMessage({ type }, [channel.port2]);
    } catch (error) {
      channel.port2.close();
      finish(() => reject(error));
    }
  });
}
