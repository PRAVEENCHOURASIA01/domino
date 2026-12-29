import { parseExport, type ParseReply } from './parse';

export type WorkerRequest = { file: File; columns?: { site: number; username: number } };
export type WorkerReply = { type: 'ready' } | ParseReply;

const scope = self as unknown as { postMessage(reply: WorkerReply): void; onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null };

scope.onmessage = (event) => {
  void parseExport(event.data.file, event.data.columns).then((reply) => scope.postMessage(reply));
};
scope.postMessage({ type: 'ready' });
