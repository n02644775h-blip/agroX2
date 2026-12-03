import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export const LiquidGlassDefs: React.FC = () => {
  const { isDark } = useTheme();

  return (
    <>
      {/* Lightweight optical SVG gradients & refraction primitives */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed h-0 w-0 overflow-hidden"
        focusable="false"
      >
        <defs>
          <filter id="fb-liquid-refract" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011 0.016"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="4"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <linearGradient id="fb-lime-emerald-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
            <stop offset="50%" stopColor="rgba(183,227,109,0.45)" />
            <stop offset="100%" stopColor="rgba(56,118,90,0.28)" />
          </linearGradient>
        </defs>
      </svg>

      {/* Fixed subtle ambient light field behind Frosted & Obsidian Liquid Glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className="lg-orb-animate absolute -top-36 -left-28 h-[520px] w-[520px] rounded-full blur-3xl opacity-85 dark:opacity-65"
          style={{
            background: isDark
              ? 'radial-gradient(circle, rgba(255,255,255,0.09) 0%, rgba(148,163,184,0.04) 50%, rgba(14,16,19,0) 76%)'
              : 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(186,218,255,0.52) 48%, rgba(235,240,247,0) 76%)'
          }}
        />
        <div
          className="lg-orb-animate absolute top-[22%] -right-32 h-[540px] w-[540px] rounded-full blur-3xl opacity-80 dark:opacity-55"
          style={{
            animationDelay: '-5s',
            background: isDark
              ? 'radial-gradient(circle, rgba(183,227,109,0.085) 0%, rgba(120,130,145,0.04) 48%, rgba(14,16,19,0) 78%)'
              : 'radial-gradient(circle, rgba(183,227,109,0.24) 0%, rgba(186,230,253,0.42) 52%, rgba(235,240,247,0) 78%)'
          }}
        />
        <div
          className="lg-orb-animate absolute -bottom-40 left-[18%] h-[480px] w-[480px] rounded-full blur-3xl opacity-75 dark:opacity-45"
          style={{
            animationDelay: '-9s',
            background: isDark
              ? 'radial-gradient(circle, rgba(148,163,184,0.08) 0%, rgba(36,39,44,0.22) 55%, rgba(14,16,19,0) 78%)'
              : 'radial-gradient(circle, rgba(255,255,255,0.90) 0%, rgba(203,223,248,0.56) 55%, rgba(235,240,247,0) 78%)'
          }}
        />
      </div>
    </>
  );
};
