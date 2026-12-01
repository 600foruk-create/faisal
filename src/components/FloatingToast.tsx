'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastPayload {
  text: string;
  type: 'success' | 'error';
}

interface FloatingToastProps {
  toast: ToastPayload | null;
  onClose: () => void;
}

export function FloatingToast({ toast, onClose }: FloatingToastProps) {
  if (!toast) return null;

  const isSuccess = toast.type === 'success';
  return (
    <div
      role="alert"
      className="fixed top-4 left-1/2 z-[120] -translate-x-1/2 w-[min(92vw,540px)] pointer-events-auto"
    >
      <div
        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs font-bold shadow-2xl border backdrop-blur-xs ${
          isSuccess
            ? 'bg-emerald-600 text-white border-emerald-400/70'
            : 'bg-rose-600 text-white border-rose-400/70'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isSuccess ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-white" />
          )}
          <span className="leading-snug break-words">{toast.text}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="shrink-0 cursor-pointer rounded-md p-1 text-white/90 hover:bg-white/15 hover:text-white transition"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
