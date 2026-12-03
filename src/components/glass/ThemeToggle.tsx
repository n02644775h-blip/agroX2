import React, { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
  showTextLabels?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  compact = false,
  showTextLabels = true,
  className = ''
}) => {
  const { isDark, setTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const toggleId = useId();
  const layoutId = `fb-theme-pill-${toggleId}`;

  return (
    <div
      role="group"
      aria-label="Theme appearance switcher"
      className={`relative inline-flex items-center p-1 rounded-full border border-white/70 dark:border-white/10 bg-slate-900/6 dark:bg-black/38 shadow-[inset_0_1px_2px_rgba(15,23,42,0.08),0_1px_0_rgba(255,255,255,0.7)] dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.5),0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md transition-colors ${
        compact ? 'gap-0.5' : 'gap-1 w-full'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        aria-label="Switch to Frosted Glass Light Mode"
        className={`relative flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px] min-h-[32px]' : 'flex-1 px-3 py-1.5 text-xs min-h-[36px]'
        } ${!isDark ? 'text-[#16181D]' : 'text-[#A1A1AA] hover:text-white'}`}
      >
        {!isDark && (
          <motion.span
            layoutId={prefersReducedMotion ? undefined : layoutId}
            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-gradient-to-b from-white via-white/95 to-slate-100/90 border border-white shadow-[0_3px_10px_-2px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,1)]"
          />
        )}
        <Sun
          className={`relative z-10 w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            !isDark ? 'text-amber-500 scale-105' : ''
          }`}
        />
        {showTextLabels && <span className="relative z-10">Light</span>}
      </button>

      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        aria-label="Switch to Obsidian Glass Dark Mode"
        className={`relative flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px] min-h-[32px]' : 'flex-1 px-3 py-1.5 text-xs min-h-[36px]'
        } ${isDark ? 'text-[#F5F5F7]' : 'text-[#525B66] hover:text-[#16181D]'}`}
      >
        {isDark && (
          <motion.span
            layoutId={prefersReducedMotion ? undefined : layoutId}
            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-gradient-to-b from-[#343842]/95 to-[#22252C]/95 border border-white/20 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)]"
          />
        )}
        <Moon
          className={`relative z-10 w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            isDark ? 'text-[#B7E36D] scale-105' : ''
          }`}
        />
        {showTextLabels && <span className="relative z-10">Dark</span>}
      </button>
    </div>
  );
};

