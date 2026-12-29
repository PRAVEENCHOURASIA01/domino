/** Three dominoes, the last one down. */
export const Mark = () => (
  <svg width="30" height="22" viewBox="0 0 30 22" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="1.5" y="2.5" width="5" height="17" rx="1.3" />
      <rect x="10" y="2.5" width="5" height="17" rx="1.3" transform="rotate(12 15 19.5)" />
    </g>
    <rect x="17.5" y="2.5" width="5" height="17" rx="1.3" fill="currentColor" transform="rotate(30 22.5 19.5)" />
  </svg>
);
