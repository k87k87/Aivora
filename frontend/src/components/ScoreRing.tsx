"use client";

import { motion } from "framer-motion";

interface ScoreRingProps {
  score: number; // 0 to 100
  size?: number; // diameter in px
  strokeWidth?: number;
  strokeColor?: string;
  label?: string;
  sublabel?: string;
}

export default function ScoreRing({
  score,
  size = 140,
  strokeWidth = 10,
  strokeColor: customStrokeColor,
  label,
  sublabel,
}: ScoreRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  // Determine color scheme based on score or custom
  let strokeColor = customStrokeColor || "#34D399"; // emerald
  let glowColor = "rgba(52, 211, 153, 0.35)";
  if (!customStrokeColor) {
    if (score < 40) {
      strokeColor = "#F43F5E"; // rose
      glowColor = "rgba(244, 63, 94, 0.35)";
    } else if (score < 70) {
      strokeColor = "#F59E0B"; // amber
      glowColor = "rgba(245, 158, 11, 0.35)";
    }
  }

  // Dynamic font sizing based on ring diameter and score character length
  const isCompact = size <= 76;
  const isMedium = size > 76 && size <= 110;
  const isThreeDigits = Math.round(score) >= 100;

  const scoreFontSize = isCompact
    ? isThreeDigits
      ? "text-[14px] font-bold"
      : "text-[16px] font-bold"
    : isMedium
    ? isThreeDigits
      ? "text-xl font-bold"
      : "text-2xl font-bold"
    : isThreeDigits
    ? "text-3xl font-bold"
    : "text-4xl font-bold";

  const percentFontSize = isCompact
    ? "text-[9px] font-semibold"
    : isMedium
    ? "text-xs font-semibold"
    : "text-sm font-semibold";

  return (
    <div className="flex flex-col items-center justify-center relative">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          className="rotate-[-90deg] overflow-visible"
        >
          {/* Background track circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="rgba(255, 255, 255, 0.08)"
            strokeWidth={strokeWidth}
          />
          {/* Animated active progress circle */}
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            style={{ filter: `drop-shadow(0 0 8px ${glowColor})` }}
          />
        </svg>

        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none pointer-events-none px-1">
          <div className="flex items-baseline justify-center">
            <motion.span
              className={`font-heading tracking-tight text-white leading-none ${scoreFontSize}`}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6 }}
            >
              {Math.round(score)}
            </motion.span>
            <span className={`${percentFontSize} text-slate-400 ml-0.5 leading-none`}>%</span>
          </div>
          {label && (
            <span
              className={`${
                isCompact ? "text-[8px]" : "text-[11px]"
              } font-medium text-slate-400 uppercase tracking-wider mt-0.5 leading-none`}
            >
              {label}
            </span>
          )}
        </div>
      </div>
      {sublabel && (
        <span className="text-xs text-slate-400 mt-2 font-medium">{sublabel}</span>
      )}
    </div>
  );
}
