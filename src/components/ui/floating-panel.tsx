import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  AnimatePresence,
  motion,
  MotionConfig,
  useReducedMotion,
} from 'motion/react';
import { ArrowLeft } from 'lucide-react';

const FLOATING_SPRING = {
  type: 'spring' as const,
  bounce: 0.14,
  stiffness: 420,
  damping: 30,
  mass: 0.85,
};

interface FloatingPanelContextType {
  isOpen: boolean;
  openFloatingPanel: () => void;
  closeFloatingPanel: (restoreFocus?: boolean) => void;
  uniqueId: string;
  triggerId: string;
  panelId: string;
  labelId: string;
  note: string;
  setNote: (note: string) => void;
  title: string;
  setTitle: (title: string) => void;
  align: 'left' | 'right' | 'center';
  direction: 'bottom' | 'top';
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

const FloatingPanelContext = createContext<FloatingPanelContextType | undefined>(undefined);

function useFloatingPanel() {
  const context = useContext(FloatingPanelContext);
  if (!context) {
    throw new Error('useFloatingPanel must be used within a FloatingPanelRoot');
  }
  return context;
}

interface FloatingPanelRootProps {
  children: React.ReactNode;
  className?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: 'left' | 'right' | 'center';
  direction?: 'bottom' | 'top';
}

export function FloatingPanelRoot({
  children,
  className = '',
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  align = 'left',
  direction = 'bottom',
}: FloatingPanelRootProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [note, setNote] = useState('');
  const [title, setTitle] = useState('');
  const reactId = useId();
  const uniqueId = `fp-${reactId.replace(/:/g, '')}`;
  const triggerId = `${uniqueId}-trigger`;
  const panelId = `${uniqueId}-dialog`;
  const labelId = `${uniqueId}-label`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpenState = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const openFloatingPanel = useCallback(() => {
    setOpenState(true);
  }, [setOpenState]);

  const closeFloatingPanel = useCallback(
    (restoreFocus = false) => {
      setOpenState(false);
      if (restoreFocus) {
        setTimeout(() => {
          triggerRef.current?.focus();
        }, 0);
      }
    },
    [setOpenState]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closeFloatingPanel(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented) return;
        event.preventDefault();
        closeFloatingPanel(true);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeFloatingPanel]);

  return (
    <FloatingPanelContext.Provider
      value={{
        isOpen,
        openFloatingPanel,
        closeFloatingPanel,
        uniqueId,
        triggerId,
        panelId,
        labelId,
        note,
        setNote,
        title,
        setTitle,
        align,
        direction,
        triggerRef,
      }}
    >
      <MotionConfig transition={FLOATING_SPRING} reducedMotion="user">
        <div ref={containerRef} className={`relative inline-block ${className}`}>
          {children}
        </div>
      </MotionConfig>
    </FloatingPanelContext.Provider>
  );
}

interface FloatingPanelTriggerProps {
  children: React.ReactNode;
  className?: string;
  title: string;
  ariaLabel?: string;
}

export function FloatingPanelTrigger({
  children,
  className = '',
  title,
  ariaLabel,
}: FloatingPanelTriggerProps) {
  const {
    isOpen,
    openFloatingPanel,
    closeFloatingPanel,
    uniqueId,
    triggerId,
    panelId,
    setTitle,
    triggerRef,
  } = useFloatingPanel();
  const prefersReducedMotion = useReducedMotion();

  const handleClick = () => {
    if (isOpen) {
      closeFloatingPanel(false);
    } else {
      setTitle(title);
      openFloatingPanel();
    }
  };

  return (
    <motion.button
      ref={triggerRef}
      id={triggerId}
      type="button"
      layoutId={prefersReducedMotion ? undefined : `floating-panel-trigger-${uniqueId}`}
      whileHover={prefersReducedMotion ? undefined : { y: -1 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
      onClick={handleClick}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls={isOpen ? panelId : undefined}
      aria-label={ariaLabel || title}
      className={`cursor-pointer ${className}`}
    >
      <motion.span
        layoutId={prefersReducedMotion ? undefined : `floating-panel-label-${uniqueId}`}
        className="inline-flex items-center gap-2"
      >
        {children}
      </motion.span>
    </motion.button>
  );
}

interface FloatingPanelContentProps {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function FloatingPanelContent({
  children,
  className = '',
  ariaLabel,
}: FloatingPanelContentProps) {
  const { isOpen, uniqueId, panelId, labelId, title, align, direction } =
    useFloatingPanel();
  const prefersReducedMotion = useReducedMotion();

  const alignClasses =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  const directionClasses =
    direction === 'top' ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)]';

  const originStyle =
    direction === 'top'
      ? align === 'right'
        ? 'bottom right'
        : align === 'center'
        ? 'bottom center'
        : 'bottom left'
      : align === 'right'
      ? 'top right'
      : align === 'center'
      ? 'top center'
      : 'top left';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={title ? labelId : undefined}
          aria-label={!title ? ariaLabel || 'Floating action panel' : ariaLabel}
          layoutId={prefersReducedMotion ? undefined : `floating-panel-${uniqueId}`}
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  scale: 0.92,
                  y: direction === 'top' ? 10 : -10,
                }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  scale: 1,
                  y: 0,
                }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  scale: 0.94,
                  y: direction === 'top' ? 8 : -8,
                }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.12 }
              : FLOATING_SPRING
          }
          style={{ transformOrigin: originStyle }}
          className={`absolute ${directionClasses} ${alignClasses} z-50 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-[0_24px_60px_rgba(11,21,40,0.22)] outline-none ${className}`}
        >
          {title && (
            <span id={labelId} className="sr-only">
              {title}
            </span>
          )}
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface FloatingPanelFormProps {
  children: React.ReactNode;
  onSubmit?: (note: string) => void;
  className?: string;
}

export function FloatingPanelForm({
  children,
  onSubmit,
  className = '',
}: FloatingPanelFormProps) {
  const { note, setNote, closeFloatingPanel } = useFloatingPanel();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit?.(note);
    setNote('');
    closeFloatingPanel(true);
  };

  return (
    <form onSubmit={handleSubmit} className={`flex flex-col ${className}`}>
      {children}
    </form>
  );
}

interface FloatingPanelHeaderProps {
  children: React.ReactNode;
  className?: string;
}

export function FloatingPanelHeader({
  children,
  className = '',
}: FloatingPanelHeaderProps) {
  const { labelId, title } = useFloatingPanel();

  return (
    <div
      id={!title ? labelId : undefined}
      className={`border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 text-xs font-bold text-slate-900 ${className}`}
    >
      {children}
    </div>
  );
}

interface FloatingPanelBodyProps {
  children: React.ReactNode;
  className?: string;
}

export function FloatingPanelBody({
  children,
  className = '',
}: FloatingPanelBodyProps) {
  return <div className={`p-4 ${className}`}>{children}</div>;
}

interface FloatingPanelFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function FloatingPanelFooter({
  children,
  className = '',
}: FloatingPanelFooterProps) {
  return (
    <div
      className={`flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 ${className}`}
    >
      {children}
    </div>
  );
}

interface FloatingPanelLabelProps {
  children: React.ReactNode;
  htmlFor: string;
  className?: string;
}

export function FloatingPanelLabel({
  children,
  htmlFor,
  className = '',
}: FloatingPanelLabelProps) {
  const { uniqueId } = useFloatingPanel();
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.label
      layoutId={prefersReducedMotion ? undefined : `floating-panel-label-text-${uniqueId}`}
      htmlFor={htmlFor}
      className={`mb-2 block text-xs font-bold text-slate-800 ${className}`}
    >
      {children}
    </motion.label>
  );
}

interface FloatingPanelTextareaProps {
  id: string;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

export function FloatingPanelTextarea({
  id,
  className = '',
  placeholder = 'Write a note or campus question...',
  required = false,
}: FloatingPanelTextareaProps) {
  const { note, setNote } = useFloatingPanel();

  return (
    <textarea
      id={id}
      value={note}
      required={required}
      onChange={(e) => setNote(e.target.value)}
      placeholder={placeholder}
      className={`w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0077C8] focus:bg-white focus:outline-none ${className}`}
    />
  );
}

interface FloatingPanelCloseButtonProps {
  className?: string;
  label?: string;
}

export function FloatingPanelCloseButton({
  className = '',
  label = 'Close',
}: FloatingPanelCloseButtonProps) {
  const { closeFloatingPanel } = useFloatingPanel();

  return (
    <button
      type="button"
      onClick={() => closeFloatingPanel(true)}
      aria-label={label}
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer ${className}`}
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

interface FloatingPanelSubmitButtonProps {
  className?: string;
  children?: React.ReactNode;
}

export function FloatingPanelSubmitButton({
  className = '',
  children = 'Send Note',
}: FloatingPanelSubmitButtonProps) {
  return (
    <button
      type="submit"
      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#0077C8] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#0060a3] cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

interface FloatingPanelButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
  closeOnClick?: boolean;
}

export function FloatingPanelButton({
  children,
  onClick,
  className = '',
  ariaLabel,
  closeOnClick = true,
}: FloatingPanelButtonProps) {
  const { closeFloatingPanel } = useFloatingPanel();
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
      onClick={() => {
        onClick?.();
        if (closeOnClick) {
          closeFloatingPanel(false);
        }
      }}
      aria-label={ariaLabel}
      className={`flex w-full min-h-[38px] items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer ${className}`}
    >
      {children}
    </motion.button>
  );
}
