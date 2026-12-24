/** The Consumed happy face on its own, winking: no circle and no fill. */
export function SaveMomentFace({ size = 56 }: { size?: number }) {
  return (
    <svg viewBox="20 30 60 48" width={size} height={size * 0.8} aria-hidden="true"
      fill="none" stroke="#7c3aed" strokeWidth="5" strokeLinecap="round" data-testid="save-moment-face">
      <path d="M28 47q7-6 14 0" />
      <path d="M59 43h13" />
      <path d="M33 62q17 16 34 0" />
    </svg>
  );
}
