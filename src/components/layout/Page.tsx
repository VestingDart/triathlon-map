import type { ReactNode } from 'react';
import { cx } from '@/components/ui/primitives';

/** Standard scrolling page container */
export function Page({ children, className, wide }: { children: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div
      className={cx(
        'mx-auto w-full px-4 pt-5 pb-32 sm:px-6 lg:px-10 lg:pt-10 lg:pb-14',
        wide ? 'max-w-[1600px]' : 'max-w-[1360px]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PageFallback() {
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pt-6 sm:px-6 lg:px-10 lg:pt-10">
      <div className="skeleton mb-3 h-5 w-40 rounded-lg" />
      <div className="skeleton mb-8 h-14 w-80 max-w-full rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="skeleton h-56 rounded-3xl md:col-span-2" />
        <div className="skeleton h-56 rounded-3xl" />
        <div className="skeleton h-40 rounded-3xl" />
        <div className="skeleton h-40 rounded-3xl" />
        <div className="skeleton h-40 rounded-3xl" />
      </div>
    </div>
  );
}
