"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { CompetitorFrequency } from "@/lib/types";

interface CompetitorChartProps {
  competitors: CompetitorFrequency[];
}

export default function CompetitorChart({ competitors }: CompetitorChartProps) {
  if (!competitors || competitors.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-sm">
        <p>No competitors outranking you in this scan.</p>
        <p className="text-xs text-slate-600 mt-1">Your business achieved top ranking across scanned prompts!</p>
      </div>
    );
  }

  // Take top 6 competitors for clean chart
  const data = competitors.slice(0, 6).map((c) => ({
    name: c.name.length > 22 ? c.name.substring(0, 20) + "..." : c.name,
    fullName: c.name,
    count: c.count,
    bestRank: c.best_rank,
  }));

  const COLORS = ["#6366F1", "#818CF8", "#A5B4FC", "#38BDF8", "#22D3EE", "#34D399"];

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div className="bg-slate-900/95 border border-white/10 rounded-xl p-3 shadow-xl backdrop-blur-md text-xs">
          <p className="font-semibold text-white mb-1">{item.fullName}</p>
          <div className="flex items-center gap-2 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-indigo-400" />
            <span>Appeared in <strong>{item.count}</strong> prompts</span>
          </div>
          <p className="text-slate-400 mt-1">
            Best Position: #{item.bestRank !== 999 ? item.bestRank : 1}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
        >
          <XAxis
            type="number"
            stroke="#64748b"
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
          />
          <YAxis
            type="category"
            dataKey="name"
            stroke="#94a3b8"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            width={120}
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar
            dataKey="count"
            radius={[0, 6, 6, 0]}
            animationDuration={1200}
          >
            {data.map((_, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
