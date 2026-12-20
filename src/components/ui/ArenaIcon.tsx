export type ArenaIconName = 'registrations' | 'checkins' | 'capacity' | 'events' | 'scanner' | 'tasks' | 'overview' | 'chat' | 'mail' | 'key' | 'access' | 'audit';

export function ArenaIcon({ name, className = 'h-10 w-10', lazy = false }: { name: ArenaIconName; className?: string; lazy?: boolean }) {
  return (
    <img
      src={`/icons/${name}.png?v=5`}
      alt=""
      aria-hidden="true"
      width={128}
      height={128}
      decoding="async"
      loading={lazy ? 'lazy' : 'eager'}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}
