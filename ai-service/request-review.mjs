import { randomUUID } from 'node:crypto';

export const reviewContentType = 'application/x-ndjson';

export function createRequestReviews() {
  const sessions = new Map();
  return {
    open(response, origin, signal, templates, log) {
      const session = randomUUID();
      const pending = new Map();
      let step = 0;
      const emit = (event) => {
        if (!response.destroyed && !response.writableEnded) response.write(`${JSON.stringify(event)}\n`);
      };
      sessions.set(session, { origin, pending });
      response.writeHead(200, {
        'Content-Type': `${reviewContentType}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no'
      });
      emit({ type: 'template', session, templates });

      return {
        async before(request, requestSignal = signal) {
          const id = ++step;
          const active = AbortSignal.any([signal, requestSignal]);
          active.throwIfAborted();
          await new Promise((resolve, reject) => {
            const onAbort = () => {
              pending.delete(id);
              reject(active.reason);
            };
            pending.set(id, () => {
              pending.delete(id);
              active.removeEventListener('abort', onAbort);
              log?.('worksheet.request_approved', { step: id, task: request.task });
              resolve();
            });
            active.addEventListener('abort', onAbort, { once: true });
            log?.('worksheet.awaiting_approval', { step: id, task: request.task });
            emit({ type: 'request', request: { step: id, ...request } });
          });
          active.throwIfAborted();
          return id;
        },
        usage(id, usage) {
          emit({ type: 'usage', step: id, usage });
        },
        output(id, text, truncated) {
          emit({ type: 'output', step: id, text, truncated });
        },
        notice(message) {
          emit({ type: 'notice', message });
        },
        end(event) {
          emit(event);
          response.end();
        },
        close() {
          sessions.delete(session);
        }
      };
    },
    approve(session, step, origin) {
      const review = sessions.get(session);
      const approve = review?.origin === origin && review?.pending.get(step);
      if (!approve) return false;
      approve();
      return true;
    }
  };
}
