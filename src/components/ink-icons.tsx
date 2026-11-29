// Ícones das peças, no mesmo desenho que elas têm no tanque.

type IconProps = { className?: string };

export function IconRedemoinho({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M12 4a8 8 0 0 1 7.4 5" />
      <path d="M19.6 14.8A8 8 0 0 1 9 19.4" />
      <path d="M5.1 16A8 8 0 0 1 7 6" />
      <path d="m20.2 5.6-.6 3.6-3.4-1.1" />
      <path d="m10.8 21.6-2-2.4 2.3-2.7" />
      <path d="M3.4 10.2 6.8 6l1.2 3.6" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconRalo({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="5.5" />
      <path d="M12 9v6M9.4 10.5l5.2 3M14.6 10.5l-5.2 3" strokeWidth="1.6" />
      <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" />
      <path d="M12 21.5A9.5 9.5 0 0 1 2.5 12" />
    </svg>
  );
}

export function IconFonte({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="6.5" opacity="0.7" />
      <circle cx="12" cy="12" r="10" opacity="0.4" />
    </svg>
  );
}

export function IconCorrenteza({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12h15" />
      <path d="m14 6 6 6-6 6" />
      <path d="m6 9 3 3-3 3" opacity="0.6" />
    </svg>
  );
}
