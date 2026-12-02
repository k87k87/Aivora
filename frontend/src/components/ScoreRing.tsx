"use client";

import { cn } from "@/lib/utils";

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
  size = 96,
  strokeWidth = 8,
  strokeColor,
  label,
  sublabel,
}: ScoreRingProps) {
  const clampedScore = Math.min(100, Math.max(0, Math.round(score)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (circumference * Math.max(clampedScore, 2)) / 100;

  const tone =
    clampedScore >= 70
      ? "success"
      : clampedScore >= 40
      ? "warning"
      : "destructive";

  return (
    <div className="flex flex-col items-center justify-center relative select-none">
      <div
        className="relative grid place-items-center"
        style={{ width: size, height: size }}
      >
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="-rotate-90"
        >
          {/* Background circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-muted"
          />

          {/* Value circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={cn(
              "transition-[stroke-dashoffset] duration-1000",
              strokeColor
                ? ""
                : tone === "success"
                ? "stroke-success"
                : tone === "warning"
                ? "stroke-warning"
                : "stroke-destructive"
            )}
            style={strokeColor ? { stroke: strokeColor } : undefined}
          />
        </svg>

        {/* Center percentage */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="font-display text-3xl font-bold leading-none text-foreground">
            {clampedScore}
            <span className="text-sm font-normal text-muted-foreground">%</span>
          </span>
        </div>
      </div>

      {label && (
        <b className="mt-2 font-mono text-[11px] uppercase tracking-widest text-foreground text-center">
          {label}
        </b>
      )}
      {sublabel && (
        <span className="text-xs text-muted-foreground text-center block mt-0.5">
          {sublabel}
        </span>
      )}
    </div>
  );
}
