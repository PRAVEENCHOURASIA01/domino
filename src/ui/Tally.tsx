import css from './Tally.module.css';

/** One small domino per account, tipped over if it falls. For long lists, a plain bar. */
export function Tally({ count, total, mode }: { count: number; total: number; mode: 'attack' | 'lockout' }) {
  if (total === 0) return null;
  if (total > 30) {
    return (
      <svg className={`${css.tally} ${css[mode]}`} viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true">
        <rect className={css.track} y="4" width="120" height="4" />
        <rect className={css.fill} y="4" width={(120 * count) / total} height="4" />
      </svg>
    );
  }
  return (
    <svg className={`${css.tally} ${css[mode]}`} viewBox={`0 0 ${total * 8 + 4} 14`} width={total * 8 + 4} height="14" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <rect key={i} x={i * 8 + 1} y="1.5" width="3" height="11" rx="0.8" className={i < count ? css.down : css.up} transform={i < count && mode === 'attack' ? `rotate(24 ${i * 8 + 4} 12.5)` : undefined} />
      ))}
    </svg>
  );
}
