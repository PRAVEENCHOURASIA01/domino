import type { ParseReply } from './parse';
import type { WorkerReply, WorkerRequest } from './worker';

let worker: Worker | undefined;
let ready: Promise<void> | undefined;

/** Start the worker early, so opening a file later needs no network request. */
export function startWorker(): Promise<void> {
  ready ??= new Promise((resolve, reject) => {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', function first(event: MessageEvent<WorkerReply>) {
      if (event.data.type !== 'ready') return;
      worker!.removeEventListener('message', first);
      document.documentElement.dataset.ready = 'true';
      resolve();
    });
    worker.addEventListener('error', () => reject(new Error('The file reader could not start.')), { once: true });
  });
  return ready;
}

export async function readExport(request: WorkerRequest): Promise<ParseReply> {
  await startWorker();
  return new Promise((resolve, reject) => {
    const done = (event: MessageEvent<WorkerReply>) => {
      if (event.data.type === 'ready') return;
      cleanup();
      resolve(event.data);
    };
    const failed = () => {
      cleanup();
      reject(new Error('The file could not be read.'));
    };
    const cleanup = () => {
      worker!.removeEventListener('message', done);
      worker!.removeEventListener('error', failed);
    };
    worker!.addEventListener('message', done);
    worker!.addEventListener('error', failed);
    worker!.postMessage(request);
  });
}
