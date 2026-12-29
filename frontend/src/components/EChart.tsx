"use client";

import { useEffect, useRef } from "react";
import { BarChart, PieChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { SVGRenderer } from "echarts/renderers";

echarts.use([BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, SVGRenderer]);

export interface EChartProps {
  option: echarts.EChartsCoreOption;
  /** Says in words what the picture shows */
  label: string;
  className?: string;
  onPick?: (index: number) => void;
}

/** Apache ECharts with only the parts we use. Loaded after the page, see charts.tsx. */
export default function EChart({ option, label, className, onPick }: EChartProps) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const pick = useRef(onPick);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const made = echarts.init(box.current!, null, { renderer: "svg" });
    chart.current = made;
    made.on("click", (e) => pick.current?.(e.dataIndex));
    const sizes = new ResizeObserver(() => made.resize());
    sizes.observe(box.current!);
    return () => {
      sizes.disconnect();
      made.dispose();
    };
  }, []);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { fontFamily } = getComputedStyle(document.body);
    chart.current?.setOption({ animation: !still, animationDuration: 900, animationEasing: "cubicOut", textStyle: { fontFamily }, ...option }, true);
  }, [option]);

  return <div ref={box} role="img" aria-label={label} dir="ltr" className={className} />;
}
