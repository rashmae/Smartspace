import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Download, PlayCircle } from 'lucide-react';
import SmartSpaceLogo from './SmartSpaceLogo';

interface DemoVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DemoVideoModal: React.FC<DemoVideoModalProps> = ({ isOpen, onClose }) => {
  const prefersReducedMotion = useReducedMotion();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => closeBtnRef.current?.focus(), 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-video-modal-title"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 my-6"
          >
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 border-b border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <SmartSpaceLogo size={26} compact={true} theme="dark" />
                <div className="min-w-0">
                  <h2 id="demo-video-modal-title" className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                    <PlayCircle className="w-4 h-4 text-[#8CC63F] shrink-0" aria-hidden="true" />
                    <span>SmartSpace Website Walkthrough Video</span>
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    Automated tour covering facility discovery, 12-hour availability, approvals, and campus portals
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="/smartspace-demo.mp4"
                  download="SmartSpace-Demo-Walkthrough.mp4"
                  className="px-3 py-1.5 rounded-lg bg-[#0077C8] hover:bg-[#0060a3] text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download MP4</span>
                </a>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close walkthrough video modal"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="bg-slate-950 p-3 sm:p-4">
              <video
                src="/smartspace-demo.mp4"
                poster="/smartspace-og.png"
                controls
                autoPlay
                playsInline
                preload="metadata"
                className="w-full aspect-video rounded-xl border border-slate-800 bg-black"
              >
                <track
                  kind="captions"
                  src="/smartspace-demo.vtt"
                  srcLang="en"
                  label="English captions"
                  default
                />
                Your browser does not support embedded MP4 playback. You can download the video using the Download MP4 button above.
              </video>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
