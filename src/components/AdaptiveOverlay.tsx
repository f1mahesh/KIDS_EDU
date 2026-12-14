import React, { useEffect, useRef } from 'react';

interface AdaptiveOverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  compact?: boolean;
  children: React.ReactNode;
}

export function AdaptiveOverlay({
  open,
  onClose,
  title,
  compact = false,
  children
}: AdaptiveOverlayProps) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const focusBefore = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !panel.current) return;
      const focusable = Array.from(panel.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], summary'
      )).filter((item) => item.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === panel.current || document.activeElement === first)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (focusBefore instanceof HTMLElement && focusBefore.isConnected) focusBefore.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={panel}
      tabIndex={-1}
      className={`ps-dialog fixed inset-0 flex justify-center bg-black/40 backdrop-blur-sm ${
        compact ? 'items-end' : 'items-end md:items-center md:p-4'
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`liquid-glass-elevated w-full max-h-[88dvh] overflow-y-auto overscroll-y-contain rounded-t-[28px] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] ${
          compact ? '' : 'md:max-w-lg md:rounded-[28px] md:p-6'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-400/50 ${
            compact ? '' : 'md:hidden'
          }`}
        />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full px-3 text-sm font-semibold opacity-75 transition hover:opacity-100 active:scale-[0.98]"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
