"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Bottom sheet on phones, centred dialog on larger screens.
 * Built on the native <dialog> element, which handles focus and Escape.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      aria-labelledby="dialog-title"
      className="m-0 mt-auto w-full max-w-none rounded-t-[1.75rem] bg-cream-50 p-0 text-ink-900 shadow-lift sm:m-auto sm:max-w-md sm:rounded-[1.75rem]"
    >
      <div className="flex flex-col gap-4 p-6 pb-safe">
        <div className="mx-auto h-1.5 w-12 rounded-full bg-cream-300 sm:hidden" aria-hidden />
        <h2 id="dialog-title" className="text-2xl font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
