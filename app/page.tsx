"use client";

import { useState } from "react";
import type { AnalyticsResult } from "@/src/server/data/orders";

type Metrics = { hits: number; misses: number; partialHits: number; hitRate: number; avgResponseMs: number };
type DbCall = { ts: string; trigger: "full_miss" | "partial_hit"; tables: string[]; storeId: string; dateFrom: string; dateTo: string; elapsedMs: number };

export default function Dashboard() {
  const [storeId, setStoreId] = useState("store1");
  const [dateFrom, setDateFrom] = useState("2025-01-01");
  const [dateTo, setDateTo] = useState("2025-12-31");
  const [loading, setLoading] = useState(false);
  const [responseMs, setResponseMs] = useState<number | null>(null);
  const [data, setData] = useState<AnalyticsResult | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [dbCalls, setDbCalls] = useState<DbCall[]>([]);
  const [invalidating, setInvalidating] = useState(false);

  async function fetchAnalytics() {
    setLoading(true);
    const start = Date.now();
    try {
      const res = await fetch(`/api/analytics?storeId=${storeId}&dateFrom=${dateFrom}&dateTo=${dateTo}`);
      setData(await res.json());
      setResponseMs(Date.now() - start);
      await fetchMetrics();
    } finally {
      setLoading(false);
    }
  }

  async function fetchMetrics() {
    const [metricsRes, dbCallsRes] = await Promise.all([fetch("/api/metrics"), fetch("/api/db-calls")]);
    setMetrics(await metricsRes.json());
    setDbCalls(await dbCallsRes.json());
  }

  async function invalidate(type: "all" | "realtime" | "stable") {
    setInvalidating(true);
    await fetch("/api/invalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, type }),
    });
    await fetchMetrics();
    setInvalidating(false);
  }

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100 p-8">
      <div className="max-w-5xl mx-auto space-y-6">

        <div>
          <h1 className="text-2xl font-bold">Analytics Cache Demo</h1>
          <p className="text-gray-400 text-sm mt-1">Redis caching — realtime 60s TTL · stable 1hr TTL</p>
        </div>

        {/* Query Form */}
        <section className="bg-gray-900 rounded-xl p-6 space-y-4">
          <h2 className="font-semibold">Query</h2>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Store ID">
              <input
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
              />
            </Field>
            <Field label="Date From">
              <input
                type="date"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </Field>
            <Field label="Date To">
              <input
                type="date"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={fetchAnalytics}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              {loading ? "Loading…" : "Run Query"}
            </button>
            {responseMs !== null && (
              <span className={`text-sm font-mono px-3 py-1 rounded-full ${
                responseMs < 500 ? "bg-green-900 text-green-300" :
                responseMs < 5000 ? "bg-yellow-900 text-yellow-300" :
                "bg-red-900 text-red-300"
              }`}>
                {responseMs < 1000 ? `${responseMs}ms` : `${(responseMs / 1000).toFixed(1)}s`}
              </span>
            )}
          </div>
        </section>

        {/* Cache Metrics */}
        <section className="bg-gray-900 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Cache Metrics</h2>
            <button onClick={fetchMetrics} className="text-xs text-gray-400 hover:text-gray-200">Refresh</button>
          </div>
          {metrics ? (
            <div className="grid grid-cols-5 gap-4">
              <Stat label="Hits" value={metrics.hits} color="text-green-400" />
              <Stat label="Partial Hits" value={metrics.partialHits} color="text-orange-400" />
              <Stat label="Misses" value={metrics.misses} color="text-red-400" />
              <Stat label="Hit Rate" value={`${metrics.hitRate}%`} color="text-blue-400" />
              <Stat label="Avg Response" value={`${metrics.avgResponseMs}ms`} color="text-yellow-400" />
            </div>
          ) : (
            <p className="text-gray-500 text-sm">Run a query to populate metrics.</p>
          )}
          <div className="flex gap-2 pt-2 border-t border-gray-800 flex-wrap">
            <span className="text-xs text-gray-400 self-center">Invalidate:</span>
            {(["all", "realtime", "stable"] as const).map((type) => (
              <button
                key={type}
                onClick={() => invalidate(type)}
                disabled={invalidating}
                className="text-xs px-3 py-1 rounded-lg border border-gray-700 hover:border-gray-400 disabled:opacity-50 transition-colors"
              >
                {type === "all" ? "All keys" : type === "realtime" ? "Realtime only" : "Stable only"}
              </button>
            ))}
          </div>
        </section>

        {/* DB Call Log */}
        <section className="bg-gray-900 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">DB Call Log</h2>
              <p className="text-xs text-gray-400 mt-0.5">Last 20 calls — simulated delays only, no real network time</p>
            </div>
            <button onClick={fetchMetrics} className="text-xs text-gray-400 hover:text-gray-200">Refresh</button>
          </div>
          {dbCalls.length === 0 ? (
            <p className="text-gray-500 text-sm">No DB calls yet. Run a query to see activity.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-400 border-b border-gray-800">
                  <th className="pb-2">Time</th>
                  <th className="pb-2">Trigger</th>
                  <th className="pb-2">Store</th>
                  <th className="pb-2">Date range</th>
                  <th className="pb-2">Tables</th>
                  <th className="pb-2 text-right">Duration</th>
                </tr>
              </thead>
              <tbody>
                {dbCalls.map((call, i) => (
                  <tr key={i} className="border-b border-gray-800/50">
                    <td className="py-2 font-mono text-gray-400 text-xs">{new Date(call.ts).toLocaleTimeString()}</td>
                    <td className="py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${call.trigger === "full_miss" ? "bg-red-900 text-red-300" : "bg-orange-900 text-orange-300"}`}>
                        {call.trigger === "full_miss" ? "Full Miss" : "Partial Hit"}
                      </span>
                    </td>
                    <td className="py-2 font-mono text-xs text-gray-200">{call.storeId}</td>
                    <td className="py-2 font-mono text-xs text-gray-400">{call.dateFrom} → {call.dateTo}</td>
                    <td className="py-2 text-xs text-gray-300">{call.tables.join(", ")}</td>
                    <td className="py-2 text-right font-mono">
                      <span className={call.elapsedMs >= 5000 ? "text-red-400" : call.elapsedMs >= 2000 ? "text-yellow-400" : "text-green-400"}>
                        {call.elapsedMs >= 1000 ? `${(call.elapsedMs / 1000).toFixed(1)}s` : `${call.elapsedMs}ms`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Results */}
        {data && (
          <div className="space-y-6">
            <section className="bg-gray-900 rounded-xl p-6 space-y-4">
              <h2 className="font-semibold">Overview</h2>
              <div className="grid grid-cols-3 gap-4">
                <Stat label="Total Orders" value={data.overview.totalOrders} />
                <Stat label="Total Revenue" value={`$${data.overview.totalRevenue.toLocaleString()}`} />
                <Stat label="Avg Order Value" value={`$${data.overview.avgOrderValue}`} />
              </div>
            </section>

            <section className="bg-gray-900 rounded-xl p-6 space-y-4">
              <h2 className="font-semibold">
                Carrier Breakdown
                <span className="text-xs text-yellow-400 font-normal ml-2">realtime · 60s TTL</span>
              </h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-400 border-b border-gray-800">
                    <th className="pb-2">Carrier</th><th className="pb-2">Status</th><th className="pb-2 text-right">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {data.carrierBreakdown.map((row, i) => (
                    <tr key={i} className="border-b border-gray-800/50">
                      <td className="py-2 font-medium">{row.carrier}</td>
                      <td className="py-2"><StatusBadge status={row.status} /></td>
                      <td className="py-2 text-right font-mono">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-gray-900 rounded-xl p-6 space-y-4">
              <h2 className="font-semibold">
                Revenue by Product
                <span className="text-xs text-blue-400 font-normal ml-2">stable · 1hr TTL</span>
              </h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-400 border-b border-gray-800">
                    <th className="pb-2">Product ID</th><th className="pb-2 text-right">Orders</th><th className="pb-2 text-right">Qty</th><th className="pb-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.revenueByProduct.map((row) => (
                    <tr key={row.productId} className="border-b border-gray-800/50">
                      <td className="py-2 font-mono">{row.productId}</td>
                      <td className="py-2 text-right">{row.orderCount}</td>
                      <td className="py-2 text-right">{row.totalQuantity}</td>
                      <td className="py-2 text-right text-green-400">${row.totalRevenue.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-gray-900 rounded-xl p-6 space-y-4">
              <h2 className="font-semibold">
                Revenue by Date
                <span className="text-xs text-blue-400 font-normal ml-2">stable · 1hr TTL</span>
              </h2>
              <div className="grid grid-cols-5 gap-2 max-h-52 overflow-y-auto pr-1">
                {data.revenueByDate.map((row) => (
                  <div key={row.date} className="bg-gray-800 rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-400">{row.date}</p>
                    <p className="text-sm font-medium text-green-400">${row.revenue}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label className="text-xs text-gray-400">{label}</label>
      {children}
    </div>
  );
}

function Stat({ label, value, color = "text-white" }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-xl font-bold mt-1 ${color}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    delivered: "bg-green-900 text-green-300",
    shipped: "bg-blue-900 text-blue-300",
    processing: "bg-yellow-900 text-yellow-300",
    pending: "bg-gray-700 text-gray-300",
    cancelled: "bg-red-900 text-red-300",
  };
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full ${colors[status] ?? "bg-gray-700 text-gray-300"}`}>
      {status}
    </span>
  );
}
