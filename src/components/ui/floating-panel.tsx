import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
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
  bounce: 0.12,
  stiffness: 420,
  damping: 32,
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
      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
      onClick={handleClick}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls={isOpen ? panelId : undefined}
      aria-label={ariaLabel || title}
      className={`cursor-pointer ${className}`}
    >
      <span className="inline-flex items-center gap-2">{children}</span>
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
  const { isOpen, panelId, labelId, title, align, direction, triggerRef } =
    useFloatingPanel();
  const prefersReducedMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const [resolvedDirection, setResolvedDirection] = useState<'bottom' | 'top'>(direction);
  const [shiftX, setShiftX] = useState(0);

  const recomputeBounds = useCallback(() => {
    const panelEl = panelRef.current;
    const triggerEl = triggerRef.current;
    if (!panelEl || !triggerEl) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const triggerRect = triggerEl.getBoundingClientRect();
    const panelRect = panelEl.getBoundingClientRect();
    const edgePadding = 12;

    // Flip vertically if preferred side lacks room and opposite side has more room
    const spaceAbove = triggerRect.top - edgePadding;
    const spaceBelow = vh - triggerRect.bottom - edgePadding;
    let nextDir = direction;
    if (direction === 'top' && spaceAbove < panelRect.height + 10 && spaceBelow > spaceAbove) {
      nextDir = 'bottom';
    } else if (
      direction === 'bottom' &&
      spaceBelow < panelRect.height + 10 &&
      spaceAbove > spaceBelow
    ) {
      nextDir = 'top';
    }
    setResolvedDirection(nextDir);

    // Compute horizontal shift relative to natural alignment so panel stays inside viewport
    let idealLeft = triggerRect.left;
    if (align === 'right') {
      idealLeft = triggerRect.right - panelRect.width;
    } else if (align === 'center') {
      idealLeft = triggerRect.left + triggerRect.width / 2 - panelRect.width / 2;
    }

    let deltaX = 0;
    if (idealLeft < edgePadding) {
      deltaX = edgePadding - idealLeft;
    } else if (idealLeft + panelRect.width > vw - edgePadding) {
      deltaX = vw - edgePadding - (idealLeft + panelRect.width);
    }
    setShiftX(Math.round(deltaX));
  }, [align, direction, triggerRef]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setResolvedDirection(direction);
      setShiftX(0);
      return;
    }
    recomputeBounds();
    window.addEventListener('resize', recomputeBounds);
    window.addEventListener('scroll', recomputeBounds, { passive: true });
    return () => {
      window.removeEventListener('resize', recomputeBounds);
      window.removeEventListener('scroll', recomputeBounds);
    };
  }, [isOpen, direction, recomputeBounds]);

  const alignClasses =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  const directionClasses =
    resolvedDirection === 'top' ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)]';

  const originStyle =
    resolvedDirection === 'top'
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
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={title ? labelId : undefined}
          aria-label={!title ? ariaLabel || 'Floating action panel' : ariaLabel}
          initial={
            prefersReducedMotion
              ? { opacity: 0, x: shiftX }
              : {
                  opacity: 0,
                  scale: 0.96,
                  y: resolvedDirection === 'top' ? 8 : -8,
                  x: shiftX,
                }
          }
          animate={
            prefersReducedMotion
              ? { opacity: 1, x: shiftX }
              : {
                  opacity: 1,
                  scale: 1,
                  y: 0,
                  x: shiftX,
                }
          }
          exit={
            prefersReducedMotion
              ? { opacity: 0, x: shiftX }
              : {
                  opacity: 0,
                  scale: 0.97,
                  y: resolvedDirection === 'top' ? 6 : -6,
                  x: shiftX,
                }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.12 }
              : FLOATING_SPRING
          }
          style={{ transformOrigin: originStyle }}
          className={`absolute ${directionClasses} ${alignClasses} z-[55] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-[0_18px_48px_rgba(11,21,40,0.18)] outline-none ${className}`}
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
      className={`border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-900 ${className}`}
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
      className={`flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 ${className}`}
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
  return (
    <label
      htmlFor={htmlFor}
      className={`mb-1.5 block text-xs font-semibold text-slate-800 ${className}`}
    >
      {children}
    </label>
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
      className={`w-full resize-none rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0077C8] focus:outline-none ${className}`}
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
      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer ${className}`}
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
      className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#0077C8] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0060a3] cursor-pointer ${className}`}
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
      whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
      onClick={() => {
        onClick?.();
        if (closeOnClick) {
          closeFloatingPanel(false);
        }
      }}
      aria-label={ariaLabel}
      className={`flex w-full min-h-[36px] items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer ${className}`}
    >
      {children}
    </motion.button>
  );
}
