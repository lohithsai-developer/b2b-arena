import React from 'react';

interface BacktoBaseLoaderProps {
  size?: 'lg' | 'sm';
  fullScreen?: boolean;
  label?: string;
}

export const BacktoBaseLoader: React.FC<BacktoBaseLoaderProps> = ({
  size = 'lg',
  fullScreen = false,
  label,
}) => {
  if (size === 'sm') {
    return (
      <div
        className="inline-flex items-center gap-2.5"
        role="status"
        aria-live="polite"
        aria-label={label || 'Loading'}
      >
        <svg
          className="h-5 w-5 animate-spin motion-reduce:animate-none"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="24" cy="24" r="21" stroke="#E8E3DA" strokeWidth="2.5" />
          <path
            d="M24 3 A21 21 0 0 1 45 24"
            stroke="#EA580C"
            strokeWidth="2.75"
            strokeLinecap="round"
          />
          <path
            d="M45 24 A21 21 0 0 1 24 45"
            stroke="#087986"
            strokeWidth="2.75"
            strokeLinecap="round"
          />
        </svg>
        {label && <span className="text-xs font-medium text-ink-muted">{label}</span>}
      </div>
    );
  }

  const ring = (
    <div
      className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64"
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading BacktoBase b2b arena'}
    >
      <svg
        className="absolute inset-0 h-full w-full animate-spin motion-reduce:animate-none"
        style={{ animationDuration: '1.6s' }}
        viewBox="0 0 220 220"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="110" cy="110" r="106" stroke="#E8E3DA" strokeWidth="1.25" />
        <path
          d="M 132 6 A 106 106 0 0 1 214 132"
          stroke="#EA580C"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M 214 132 A 106 106 0 0 1 92 214"
          stroke="#087986"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <img
          src="/backtobase-logo.png"
          alt="BacktoBase"
          width={176}
          height={32}
          className="h-7 w-auto object-contain sm:h-8"
        />
        <p className="mt-2.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-ink-muted">
          {label || 'LEARN. CONNECT. GROW.'}
        </p>
      </div>
    </div>
  );

  if (!fullScreen) return ring;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas-base">
      {ring}
    </div>
  );
};
