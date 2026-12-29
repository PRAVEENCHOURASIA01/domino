import type { Icon as Name } from './layout';

/** Drawn in a 16 × 16 box centred on 0,0. */
const PATHS: Record<Name, string> = {
  sim: 'M-4.5-6.5h6l3 3v10h-9zM-2-1h4v4h-4z',
  phone: 'M-4-7h8v14h-8zM-1 4.5h2',
  authenticator: 'M0-6.5a6.5 6.5 0 1 1-.01 0M0-3.5v3.7l2.4 1.6',
  card: 'M-7-4.5h14v9h-14zM-7-1.5h14M-4.5 2h3',
  id: 'M-7-5h14v10h-14zM-3.5-2.2a1.5 1.5 0 1 1-.01 0M-5.5 3c0-2.6 4-2.6 4 0M1.5-1.5h3.5M1.5 1.5h3.5',
  memory: 'M-2.5 6.5v-2.6a5.3 5.3 0 1 1 6-.3v2.9M-1.6-2.2a1.8 1.8 0 1 1 2.2 2.1v1.2M.6 3v.1',
  paper: 'M-5-7h7l3 3v11h-10zM-2.5-1.5h5M-2.5 1.5h5M-2.5 4.3h3',
  thing: 'M-5-5h10v10h-10z',
};

export const Icon = ({ name }: { name: Name }) => <path d={PATHS[name]} fill="none" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />;
