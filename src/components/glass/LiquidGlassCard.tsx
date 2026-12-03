import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';

export type LiquidGlassVariant = 'light' | 'mint' | 'dark' | 'frosted' | 'subtle' | 'elevated';

interface LiquidGlassCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: React.ReactNode;
  variant?: LiquidGlassVariant;
  interactive?: boolean;
  shimmer?: boolean;
  specular?: boolean;
}

const VARIANT_CLASS: Record<LiquidGlassVariant, string> = {
  light: 'fb-glass text-[#0D1117] dark:text-[#F5F7FA]',
  mint: 'fb-glass-subtle text-[#0D1117] dark:text-[#F5F7FA]',
  subtle: 'fb-glass-subtle text-[#0D1117] dark:text-[#F5F7FA]',
  elevated: 'fb-glass-elevated text-[#0D1117] dark:text-[#F5F7FA]',
  dark: 'fb-glass-elevated text-[#0D1117] dark:text-[#F5F7FA]',
  frosted: 'fb-glass text-[#0D1117] dark:text-[#F5F7FA]'
};

export const LiquidGlassCard: React.FC<LiquidGlassCardProps> = ({
  children,
  variant = 'light',
  interactive = false,
  shimmer = false,
  specular = true,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 25,
    active: false
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (specular && !prefersReducedMotion && cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        setSpot({ x, y, active: true });
      }
    }
    onMouseMove?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (spot.active) {
      setSpot((prev) => ({ ...prev, active: false }));
    }
    onMouseLeave?.(e);
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={
        interactive && !prefersReducedMotion
          ? { y: -2, transition: { type: 'spring', stiffness: 360, damping: 28 } }
          : undefined
      }
      className={`relative rounded-2xl sm:rounded-3xl ${VARIANT_CLASS[variant]} ${className}`}
      {...rest}
    >
      {/* Top optical crystal rim highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] border border-white/85 dark:border-white/24"
        style={{
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0) 48%)',
          WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0) 48%)'
        }}
      />

      {/* Glossy top convex wet-glass reflection band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[46%] rounded-t-[inherit] opacity-85 dark:opacity-28"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.10) 58%, transparent 100%)'
        }}
      />

      {/* Crisp diagonal glass refraction sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-80 dark:opacity-38"
        style={{
          background:
            'linear-gradient(132deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.12) 28%, transparent 56%)'
        }}
      />

      {specular && !prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 hidden md:block"
          style={{
            opacity: spot.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, rgba(255,255,255,0.34), rgba(255,255,255,0.08) 45%, transparent 75%)`
          }}
        />
      )}

      {shimmer && !prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-5 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/95 dark:via-white/45 to-transparent"
        />
      )}

      <div className="relative z-[1] h-full">{children}</div>
    </motion.div>
  );
};
