import React from 'react';
import { useApp } from '../context/AppContext';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[80] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        let icon = <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />;
        let iconWrap = 'bg-emerald-50 border-emerald-200';
        let borderClass = 'border-emerald-200/90';

        if (toast.type === 'error') {
          icon = <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />;
          iconWrap = 'bg-red-50 border-red-200';
          borderClass = 'border-red-200/90';
        } else if (toast.type === 'warning') {
          icon = <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />;
          iconWrap = 'bg-amber-50 border-amber-200';
          borderClass = 'border-amber-200/90';
        } else if (toast.type === 'info') {
          icon = <Info className="w-4 h-4 text-[#0077C8] shrink-0 mt-0.5" aria-hidden="true" />;
          iconWrap = 'bg-blue-50 border-blue-200';
          borderClass = 'border-blue-200/90';
        }

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto p-3.5 rounded-2xl border bg-white/95 backdrop-blur-md shadow-xl flex items-start justify-between gap-3 animate-in slide-in-from-bottom-3 duration-200 ${borderClass}`}
          >
            <div className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 ${iconWrap}`}>
                {icon}
              </div>
              <div className="space-y-0.5 text-xs">
                <div className="font-extrabold text-slate-950 tracking-tight">{toast.title}</div>
                <div className="text-slate-600 leading-relaxed">{toast.message}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer p-1.5 rounded-lg transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

