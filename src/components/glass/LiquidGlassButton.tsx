import React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

export type LiquidGlassButtonVariant =
  | 'lime'
  | 'accent'
  | 'emerald'
  | 'primary'
  | 'glass'
  | 'light'
  | 'danger'
  | 'ghost';

export type LiquidGlassButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface LiquidGlassButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: React.ReactNode;
  variant?: LiquidGlassButtonVariant;
  size?: LiquidGlassButtonSize;
}

const VARIANT_CLASSES: Record<LiquidGlassButtonVariant, string> = {
  lime: 'fb-btn-accent font-semibold',
  accent: 'fb-btn-accent font-semibold',
  emerald:
    'bg-gradient-to-b from-[#242830] via-[#181A1E] to-[#111317] hover:from-[#2C313B] hover:to-[#17191E] text-white dark:from-[#D4F394]/95 dark:via-[#B7E36D] dark:to-[#A2D450]/95 dark:text-[#101114] border border-white/15 dark:border-white/60 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_10px_24px_-10px_rgba(132,184,52,0.52),inset_0_1.5px_0_rgba(255,255,255,0.78)] font-semibold',
  primary:
    'bg-gradient-to-b from-[#242830] via-[#181A1E] to-[#111317] hover:from-[#2C313B] hover:to-[#17191E] text-white dark:from-[#D4F394]/95 dark:via-[#B7E36D] dark:to-[#A2D450]/95 dark:text-[#101114] border border-white/15 dark:border-white/60 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_10px_24px_-10px_rgba(132,184,52,0.52),inset_0_1.5px_0_rgba(255,255,255,0.78)] font-semibold',
  glass: 'fb-btn-glass font-medium',
  light:
    'bg-gradient-to-b from-white/72 via-white/38 to-sky-50/48 hover:from-white/85 hover:to-white/55 text-[#0D1117] dark:from-[#2C3038]/76 dark:via-[#23262D]/64 dark:to-[#1B1E24]/74 dark:text-[#F5F7FA] backdrop-blur-md border border-white/88 dark:border-white/18 shadow-[0_6px_16px_-6px_rgba(15,23,42,0.14),0_0_0_1px_rgba(15,23,42,0.05),inset_0_1.5px_0_rgba(255,255,255,1)] dark:shadow-[0_6px_16px_-6px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.22)] font-semibold',
  danger:
    'bg-gradient-to-b from-rose-500 via-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white border border-rose-300/45 shadow-[0_8px_18px_-6px_rgba(225,29,72,0.48),inset_0_1px_0_rgba(255,255,255,0.35)] font-semibold',
  ghost:
    'bg-transparent hover:bg-slate-900/6 dark:hover:bg-white/8 text-[#525B66] dark:text-[#A1A1AA] hover:text-[#16181D] dark:hover:text-white font-medium'
};

const SIZE_CLASSES: Record<LiquidGlassButtonSize, string> = {
  xs: 'min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs rounded-xl gap-1.5',
  sm: 'min-h-[40px] px-3.5 sm:px-4 py-2 text-xs rounded-xl gap-1.5 sm:gap-2',
  md: 'min-h-[42px] px-4 sm:px-5 py-2 text-xs sm:text-sm rounded-xl sm:rounded-2xl gap-2',
  lg: 'min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 text-sm rounded-xl sm:rounded-2xl gap-2'
};

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  type = 'button',
  ...rest
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={!disabled && !prefersReducedMotion ? { scale: 0.975 } : undefined}
      whileHover={!disabled && !prefersReducedMotion ? { y: -1 } : undefined}
      transition={{ type: 'spring', stiffness: 450, damping: 30 }}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36D] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#101114] disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </motion.button>
  );
};
