"use client";

import dynamic from "next/dynamic";
import { ChartSkeleton } from "@/components/Skeleton";

/** lightweight-charts only loads in the browser, never in the server render (docs/08). */
const PriceChart = dynamic(
  () => import("@/components/PriceChart").then((module) => module.PriceChart),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

export function ChartSection(props: { instrumentId: number; day: string }) {
  return <PriceChart {...props} />;
}
