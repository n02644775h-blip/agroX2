import React from 'react';

interface FrostedFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  tone?: 'dark' | 'light' | 'auto';
}

export const LiquidGlassInput: React.FC<FrostedFieldProps> = ({
  leftIcon,
  rightSlot,
  tone = 'auto',
  className = '',
  ...rest
}) => {
  const toneClass =
    tone === 'dark'
      ? 'bg-gradient-to-b from-black/35 to-[#181A1E]/80 border-white/16 text-[#F5F5F7] placeholder:text-[#8B929C] shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.08)] focus:bg-black/45 focus:border-[#B7E36D]'
      : 'fb-input placeholder:text-[#68717C] dark:placeholder:text-[#8B929C]';

  return (
    <div className="relative">
      {leftIcon && (
        <span
          className={`absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
            tone === 'dark' ? 'text-[#A1A1AA]' : 'text-[#68717C] dark:text-[#8B929C]'
          }`}
        >
          {leftIcon}
        </span>
      )}
      <input
        {...rest}
        className={`w-full ${leftIcon ? 'pl-10' : 'pl-3.5 sm:pl-4'} ${
          rightSlot ? 'pr-10' : 'pr-3.5 sm:pr-4'
        } py-2 sm:py-2.5 rounded-xl sm:rounded-2xl border backdrop-blur-md text-base sm:text-sm transition-all focus:outline-none focus:ring-2 focus:ring-[#B7E36D]/35 ${toneClass} ${className}`}
      />
      {rightSlot && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
          {rightSlot}
        </span>
      )}
    </div>
  );
};
