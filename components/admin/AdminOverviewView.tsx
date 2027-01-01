"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageSquare,
  Package,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatDateIN, formatINR } from "@/lib/utils/format";

export interface OverviewPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
}

export interface OverviewData {
  metrics: {
    totalRevenue: number;
    totalOrders: number;
    paidOrdersCount?: number;
    averageOrderValue?: number;
    totalProducts: number;
    totalCustomers: number;
    pendingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    pendingReturns: number;
    unreadMessages: number;
  };
  inventorySummary?: {
    outOfStockCount: number;
    lowStockCount: number;
    healthyStockCount: number;
    totalVariants: number;
  };
  statusDistribution?: { status: string; label: string; count: number }[];
  lowStockVariants: {
    id: string;
    size: string;
    color?: string;
    sku?: string;
    stock: number;
    product: { id: string; name: string; slug: string };
  }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    guestName: string;
    guestEmail: string;
    totalAmount: number;
    paymentMethod: string;
    paymentStatus: string;
    fulfillmentStatus: string;
    createdAt: string;
  }[];
  salesAnalytics?: {
    daily: OverviewPoint[];
    weekly: OverviewPoint[];
    monthly: OverviewPoint[];
  };
  salesSeries?: { date: string; revenue: number; orders: number }[];
}

type RangeKey = "daily" | "weekly" | "monthly";
type ChartMetric = "revenue" | "orders";

const PAYMENT_BADGE_MAP: Record<string, string> = {
  CAPTURED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  AUTHORIZED: "bg-sky-50 text-sky-700 border-sky-200",
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  REFUNDED: "bg-slate-100 text-slate-700 border-slate-200",
  PARTIALLY_REFUNDED: "bg-slate-100 text-slate-700 border-slate-200",
};

const FULFILLMENT_BADGE_MAP: Record<string, string> = {
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SHIPPED: "bg-blue-50 text-[#1677FF] border-blue-200",
  OUT_FOR_DELIVERY: "bg-blue-50 text-[#1677FF] border-blue-200",
  PROCESSING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  CONFIRMED: "bg-[#07111F] text-white border-[#07111F]",
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  CANCELLED: "bg-red-50 text-red-700 border-red-200",
  RETURN_REQUESTED: "bg-orange-50 text-orange-700 border-orange-200",
  RETURNED: "bg-slate-100 text-slate-700 border-slate-200",
};

export function AdminOverviewView({
  overview,
  onViewOrder,
  onNavigateTab,
}: {
  overview: OverviewData;
  onViewOrder: (orderId: string) => void;
  onNavigateTab: (tab: "orders" | "products" | "inbox") => void;
}) {
  const [range, setRange] = useState<RangeKey>("daily");
  const [metric, setMetric] = useState<ChartMetric>("revenue");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo<OverviewPoint[]>(() => {
    if (overview.salesAnalytics?.[range]?.length) {
      return overview.salesAnalytics[range];
    }
    return (overview.salesSeries || []).map((d) => ({
      key: d.date,
      label: d.date.slice(5),
      revenue: d.revenue,
      orders: d.orders,
    }));
  }, [overview.salesAnalytics, overview.salesSeries, range]);

  const activeIndex = hoveredIdx !== null && hoveredIdx < series.length ? hoveredIdx : series.length - 1;
  const activePoint = series[activeIndex] ?? null;

  const periodStats = useMemo(() => {
    const revenue = series.reduce((sum, p) => sum + p.revenue, 0);
    const orders = series.reduce((sum, p) => sum + p.orders, 0);
    const peak = series.reduce<OverviewPoint | null>(
      (best, cur) => (!best || cur[metric] > best[metric] ? cur : best),
      null,
    );
    return { revenue, orders, peak };
  }, [series, metric]);

  const maxVal = useMemo(() => {
    const m = Math.max(...series.map((p) => (metric === "revenue" ? p.revenue : p.orders)), 1);
    return m;
  }, [series, metric]);

  const { metrics } = overview;
  const inventory = overview.inventorySummary ?? {
    outOfStockCount: overview.lowStockVariants.filter((v) => v.stock === 0).length,
    lowStockCount: overview.lowStockVariants.filter((v) => v.stock > 0).length,
    healthyStockCount: Math.max(0, metrics.totalProducts * 4 - overview.lowStockVariants.length),
    totalVariants: Math.max(1, metrics.totalProducts * 4),
  };
  const invTotal = Math.max(
    1,
    inventory.outOfStockCount + inventory.lowStockCount + inventory.healthyStockCount,
  );

  const kpiCards = [
    {
      label: "Total Revenue",
      value: formatINR(metrics.totalRevenue),
      sub: `${metrics.paidOrdersCount ?? metrics.totalOrders} paid orders`,
      icon: IndianRupee,
      accent: "bg-[#1677FF]/10 text-[#1677FF]",
    },
    {
      label: "Total Orders",
      value: String(metrics.totalOrders),
      sub: `${metrics.cancelledOrders} cancelled`,
      icon: ShoppingBag,
      accent: "bg-[#07111F]/8 text-[#07111F]",
    },
    {
      label: "Active Products",
      value: String(metrics.totalProducts),
      sub: `${inventory.lowStockCount + inventory.outOfStockCount} stock alerts`,
      icon: Package,
      accent: "bg-sky-50 text-sky-700",
    },
    {
      label: "Total Customers",
      value: String(metrics.totalCustomers),
      sub: "Registered accounts",
      icon: Users,
      accent: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Pending Orders",
      value: String(metrics.pendingOrders),
      sub: "Awaiting fulfilment",
      icon: Clock,
      accent: "bg-amber-50 text-amber-700",
    },
    {
      label: "Delivered Orders",
      value: String(metrics.deliveredOrders),
      sub:
        metrics.totalOrders > 0
          ? `${Math.round((metrics.deliveredOrders / metrics.totalOrders) * 100)}% completion`
          : "No deliveries yet",
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-700",
    },
  ];

  const paidOrdersCount = metrics.paidOrdersCount ?? 0;
  const averageOrderValue =
    metrics.averageOrderValue ??
    (paidOrdersCount > 0 ? Math.round(metrics.totalRevenue / paidOrdersCount) : 0);

  // SVG chart coordinate math
  const svgW = 680;
  const svgH = 210;
  const padX = 18;
  const padTop = 18;
  const padBot = 28;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBot;

  const points = series.map((pt, idx) => {
    const step = series.length > 1 ? plotW / (series.length - 1) : plotW / 2;
    const x = series.length > 1 ? padX + idx * step : padX + plotW / 2;
    const val = metric === "revenue" ? pt.revenue : pt.orders;
    const ratio = maxVal > 0 ? val / maxVal : 0;
    const y = padTop + plotH - ratio * plotH;
    return { x, y, pt, val };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  return (
    <div className="space-y-6">
      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl bg-white border border-[#E4EAF2] p-4 sm:p-5 shadow-[0_1px_2px_rgba(7,17,31,0.03)] hover:border-[#1677FF]/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
                  {card.label}
                </p>
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="font-bold text-2xl mt-2.5 text-[#07111F] tabular-nums tracking-tight">
                {card.value}
              </p>
              <p className="text-[11px] text-[#7D8795] mt-1 font-medium">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Row 2: Sales Analytics + Business Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* A. Sales Analytics */}
        <div className="lg:col-span-8 rounded-xl bg-white border border-[#E4EAF2] p-5 sm:p-6 space-y-5 shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1677FF]" />
                <h2 className="font-bold text-base text-[#07111F]">Sales Analytics</h2>
              </div>
              <p className="text-xs text-[#7D8795] mt-0.5">
                Revenue &amp; order velocity across verified MongoDB orders
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#F5F8FC] border border-[#E4EAF2] p-0.5 text-[11px] font-semibold">
                {(["revenue", "orders"] as ChartMetric[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetric(m)}
                    className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                      metric === m ? "bg-white text-[#07111F] shadow-xs" : "text-[#7D8795] hover:text-[#07111F]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-lg bg-[#F5F8FC] border border-[#E4EAF2] p-0.5 text-[11px] font-semibold">
                {(["daily", "weekly", "monthly"] as RangeKey[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRange(r);
                      setHoveredIdx(null);
                    }}
                    className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                      range === r ? "bg-[#1677FF] text-white" : "text-[#7D8795] hover:text-[#07111F]"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Readout + Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-3.5 text-xs">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Selected Period
              </p>
              <p className="font-bold text-[#07111F] mt-0.5">{activePoint?.label ?? "—"}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Point Revenue
              </p>
              <p className="font-bold text-[#1677FF] mt-0.5 tabular-nums">
                {activePoint ? formatINR(activePoint.revenue) : "₹0"}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Point Orders
              </p>
              <p className="font-bold text-[#07111F] mt-0.5 tabular-nums">
                {activePoint?.orders ?? 0} orders
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Window Total
              </p>
              <p className="font-bold text-[#07111F] mt-0.5 tabular-nums">
                {formatINR(periodStats.revenue)} ({periodStats.orders})
              </p>
            </div>
          </div>

          {/* Lightweight Interactive SVG Chart */}
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-52 overflow-visible select-none"
              role="img"
              aria-label="Sales analytics over time chart"
            >
              <defs>
                <linearGradient id="tgdSalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1677FF" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#1677FF" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal guide lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padTop + plotH * (1 - t);
                return (
                  <line
                    key={t}
                    x1={padX}
                    x2={svgW - padX}
                    y1={y}
                    y2={y}
                    stroke="#E4EAF2"
                    strokeDasharray={t === 0 ? undefined : "3 3"}
                    strokeWidth="1"
                  />
                );
              })}

              {/* Subtle bar background per bucket */}
              {points.map((p, idx) => {
                const barW = Math.min(22, Math.max(8, plotW / Math.max(points.length * 1.8, 1)));
                const barH = Math.max(2, padTop + plotH - p.y);
                const isSelected = idx === activeIndex;
                return (
                  <rect
                    key={`bar-${p.pt.key}`}
                    x={p.x - barW / 2}
                    y={padTop + plotH - barH}
                    width={barW}
                    height={barH}
                    rx={4}
                    fill={isSelected ? "rgba(22,119,255,0.22)" : "rgba(22,119,255,0.08)"}
                  />
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#tgdSalesGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#1677FF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Data points & X-axis labels */}
              {points.map((p, idx) => {
                const isSelected = idx === activeIndex;
                const showLabel =
                  points.length <= 8 || idx === 0 || idx === points.length - 1 || idx % 2 === 0;
                return (
                  <g
                    key={p.pt.key}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  >
                    <rect
                      x={p.x - plotW / (points.length * 2)}
                      y={0}
                      width={plotW / points.length}
                      height={svgH}
                      fill="transparent"
                    />
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isSelected ? 5.5 : 3.5}
                      fill={isSelected ? "#1677FF" : "#FFFFFF"}
                      stroke="#1677FF"
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    {showLabel && (
                      <text
                        x={p.x}
                        y={svgH - 6}
                        textAnchor="middle"
                        className="fill-[#7D8795] text-[10px] font-medium"
                      >
                        {p.pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* D. Business Overview */}
        <div className="lg:col-span-4 rounded-xl bg-white border border-[#E4EAF2] p-5 sm:p-6 space-y-5 shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <div>
            <h2 className="font-bold text-base text-[#07111F]">Business Overview</h2>
            <p className="text-xs text-[#7D8795] mt-0.5">
              Revenue efficiency, queue load &amp; fulfilment split
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Avg. Order Value
              </p>
              <p className="font-bold text-lg text-[#07111F] mt-1 tabular-nums">
                {formatINR(averageOrderValue)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                Fulfilment Queue
              </p>
              <p className="font-bold text-lg text-[#1677FF] mt-1 tabular-nums">
                {metrics.pendingOrders} open
              </p>
            </div>
          </div>

          {/* Status Distribution Bars */}
          <div className="space-y-2.5 text-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
              Order Status Distribution
            </p>
            {(overview.statusDistribution || []).map((row) => {
              const pct =
                metrics.totalOrders > 0 ? Math.round((row.count / metrics.totalOrders) * 100) : 0;
              return (
                <div key={row.status} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#171B23]">{row.label}</span>
                    <span className="text-[#7D8795] tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#F0F4FA] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        row.status === "CANCELLED"
                          ? "bg-red-400"
                          : row.status === "DELIVERED"
                            ? "bg-emerald-500"
                            : "bg-[#1677FF]"
                      }`}
                      style={{ width: `${Math.max(row.count > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Attention Pills */}
          <div className="pt-2 border-t border-[#E4EAF2] grid grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab("orders")}
              className="flex items-center justify-between rounded-xl border border-[#E4EAF2] px-3 py-2 hover:border-[#1677FF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-[#171B23]">
                <RotateCcw className="w-3.5 h-3.5 text-[#1677FF]" /> Returns
              </span>
              <span className="font-bold tabular-nums text-[#07111F]">{metrics.pendingReturns}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("inbox")}
              className="flex items-center justify-between rounded-xl border border-[#E4EAF2] px-3 py-2 hover:border-[#1677FF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-[#171B23]">
                <MessageSquare className="w-3.5 h-3.5 text-[#1677FF]" /> Unread
              </span>
              <span className="font-bold tabular-nums text-[#07111F]">{metrics.unreadMessages}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Recent Orders Table + Inventory Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* B. Recent Orders */}
        <div className="lg:col-span-8 rounded-xl bg-white border border-[#E4EAF2] overflow-hidden shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E4EAF2] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-[#07111F]">Recent Orders</h2>
              <p className="text-xs text-[#7D8795]">
                Latest verified orders from MongoDB ({overview.recentOrders.length})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("orders")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1677FF] hover:underline cursor-pointer"
            >
              All Orders <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] text-[#7D8795] uppercase font-semibold border-b border-[#E4EAF2]">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Fulfilment</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAF2]">
                {overview.recentOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#7D8795]">
                      No orders placed yet.
                    </td>
                  </tr>
                ) : (
                  overview.recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#F5F8FC]/70 transition-colors">
                      <td className="px-4 py-3 font-bold text-[#07111F] whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#171B23]">{order.guestName}</p>
                        <p className="text-[11px] text-[#7D8795]">{order.guestEmail}</p>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums whitespace-nowrap">
                        {formatINR(order.totalAmount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                            PAYMENT_BADGE_MAP[order.paymentStatus] || "bg-slate-50 text-slate-700 border-slate-200"
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                            FULFILLMENT_BADGE_MAP[order.fulfillmentStatus] ||
                            "bg-slate-100 text-slate-700 border-slate-200"
                          }`}
                        >
                          {order.fulfillmentStatus.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#7D8795] whitespace-nowrap">
                        {formatDateIN(order.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewOrder(order.id)}
                          className="rounded-lg border border-[#E4EAF2] bg-white hover:border-[#1677FF] hover:text-[#1677FF] px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          View Order
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* C. Inventory Overview */}
        <div className="lg:col-span-4 rounded-xl bg-white border border-[#E4EAF2] p-5 sm:p-6 space-y-5 shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-base text-[#07111F] flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#1677FF]" /> Inventory Overview
              </h2>
              <p className="text-xs text-[#7D8795] mt-0.5">
                Live variant stock across active SKUs
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("products")}
              className="text-xs font-semibold text-[#1677FF] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
            <div className="rounded-xl bg-red-50/70 border border-red-200/70 p-3">
              <p className="font-bold text-lg text-red-700 tabular-nums">
                {inventory.outOfStockCount}
              </p>
              <p className="text-[10px] font-semibold uppercase text-red-600 mt-0.5">Out of Stock</p>
            </div>
            <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 p-3">
              <p className="font-bold text-lg text-amber-800 tabular-nums">
                {inventory.lowStockCount}
              </p>
              <p className="text-[10px] font-semibold uppercase text-amber-700 mt-0.5">Low (≤ 5)</p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3">
              <p className="font-bold text-lg text-emerald-700 tabular-nums">
                {inventory.healthyStockCount}
              </p>
              <p className="text-[10px] font-semibold uppercase text-emerald-700 mt-0.5">Healthy</p>
            </div>
          </div>

          {/* Stock Health Bar */}
          <div className="h-2 w-full rounded-full bg-[#F0F4FA] overflow-hidden flex">
            {inventory.healthyStockCount > 0 && (
              <div
                className="bg-emerald-500 h-full"
                style={{ width: `${(inventory.healthyStockCount / invTotal) * 100}%` }}
              />
            )}
            {inventory.lowStockCount > 0 && (
              <div
                className="bg-amber-400 h-full"
                style={{ width: `${(inventory.lowStockCount / invTotal) * 100}%` }}
              />
            )}
            {inventory.outOfStockCount > 0 && (
              <div
                className="bg-red-500 h-full"
                style={{ width: `${(inventory.outOfStockCount / invTotal) * 100}%` }}
              />
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
              Stock Alerts
            </p>
            {overview.lowStockVariants.length === 0 ? (
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-4 flex items-center gap-2.5 text-[#171B23]">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>All active variants have healthy inventory (&gt; 5 units).</span>
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {overview.lowStockVariants.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EAF2] bg-[#F5F8FC]/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#07111F] truncate">{v.product.name}</p>
                      <p className="text-[11px] text-[#7D8795]">
                        Size {v.size}
                        {v.color ? ` · ${v.color}` : ""}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold flex-shrink-0 ${
                        v.stock === 0
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {v.stock === 0 ? (
                        <>
                          <AlertTriangle className="w-3 h-3" /> 0 left
                        </>
                      ) : (
                        `${v.stock} left`
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
