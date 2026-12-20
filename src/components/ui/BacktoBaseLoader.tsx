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
  return (
    <div role="status" aria-label={label || 'Loading'} className={fullScreen ? 'mx-auto max-w-5xl p-6' : 'w-full p-4'}>
      <span className="sr-only">{label || 'Loading'}</span>
      <div className="h-4 w-1/3 rounded bg-border-subtle" />
      <div className="mt-3 h-3 w-2/3 rounded bg-border-subtle" />
      {size === 'lg' && <div className="mt-6 h-28 rounded-xl bg-canvas-subtle" />}
    </div>
  );
};
