import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Package, ShoppingBag, Store, Truck } from 'lucide-react';
import { Order, Product } from '../../types/store';
import { formatCurrency, getTotalStock } from '../../utils/format';

interface AdminDashboardTabProps {
  products: Product[];
  orders: Order[];
  mode: 'overview' | 'reports' | 'stock';
  onEditProduct: (product: Product) => void;
}

export function AdminDashboardTab({
  products,
  orders,
  mode,
  onEditProduct,
}: AdminDashboardTabProps) {
  const stats = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelado' && o.deliveryStatus !== 'cancelado');
    const revenue = validOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0);
    const pendingOrders = orders.filter(
      (o) => (o.deliveryStatus || 'aguardando_pagamento') === 'aguardando_pagamento'
    ).length;
    const shippedOrReady = orders.filter((o) =>
      ['enviado', 'em_transito', 'pronto_retirada'].includes(o.deliveryStatus || '')
    ).length;
    const deliveryCount = orders.filter((o) => o.fulfillmentType !== 'retirada').length;
    const pickupCount = orders.filter((o) => o.fulfillmentType === 'retirada').length;
    const lowStock = products.filter((p) => {
      const t = getTotalStock(p);
      return t > 0 && t <= 3;
    });
    const outOfStock = products.filter((p) => getTotalStock(p) === 0);

    // Sales trend by day (last 7 days with orders or compact timeline)
    const byDate = new Map<string, number>();
    validOrders.forEach((o) => {
      const d = new Date(o.createdAt);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      byDate.set(label, (byDate.get(label) || 0) + (Number(o.total) || 0));
    });
    const chartData = Array.from(byDate.entries())
      .slice(-10)
      .map(([date, total]) => ({ date, total: Number(total.toFixed(2)) }));

    // Best sellers
    const bestSellers = [...products]
      .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
      .slice(0, 5);

    // Revenue by category
    const byCategory = new Map<string, number>();
    validOrders.forEach((o) => {
      o.items.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const cat = prod?.category || 'Outros';
        byCategory.set(cat, (byCategory.get(cat) || 0) + item.unitPrice * item.quantity);
      });
    });
    const categoryData = Array.from(byCategory.entries())
      .map(([category, total]) => ({ category, total: Number(total.toFixed(2)) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    // Payment method breakdown
    const byPayment = new Map<string, number>();
    validOrders.forEach((o) => {
      const key = o.paymentMethod.toUpperCase();
      byPayment.set(key, (byPayment.get(key) || 0) + 1);
    });

    return {
      revenue,
      validCount: validOrders.length,
      pendingOrders,
      shippedOrReady,
      deliveryCount,
      pickupCount,
      lowStock,
      outOfStock,
      chartData,
      bestSellers,
      categoryData,
      byPayment: Array.from(byPayment.entries()),
    };
  }, [products, orders]);

  if (mode === 'stock') {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="font-display text-lg font-semibold">Controle de estoque</h3>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            Monitore peças disponíveis, baixo estoque (até 3 unidades) e itens esgotados.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Total de peças no catálogo</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{products.length}</p>
          </div>
          <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Estoque baixo (≤ 3 un.)</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{stats.lowStock.length}</p>
          </div>
          <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>Esgotadas</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{stats.outOfStock.length}</p>
          </div>
        </div>

        <div className="overflow-x-auto border" style={{ borderColor: 'var(--border)' }}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b uppercase tracking-wider" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}>
                <th className="p-3">Peça</th>
                <th className="p-3">Grade</th>
                <th className="p-3">Total</th>
                <th className="p-3">Situação</th>
                <th className="p-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
              {[...products]
                .sort((a, b) => getTotalStock(a) - getTotalStock(b))
                .map((p) => {
                  const total = getTotalStock(p);
                  return (
                    <tr key={p.id}>
                      <td className="p-3 font-medium">
                        {p.name}
                        <span className="block font-mono text-[10px]" style={{ color: 'var(--muted)' }}>{p.sku}</span>
                      </td>
                      <td className="p-3 font-mono text-[11px]" style={{ color: 'var(--muted)' }}>
                        {p.sizes.map((s) => `${s}:${p.stockBySize[s] ?? 0}`).join(' · ')}
                      </td>
                      <td className="p-3 font-mono tabular-nums font-semibold">{total}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase">
                          {total === 0 ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 opacity-60" />
                          )}
                          {total === 0 ? 'Esgotado' : total <= 3 ? 'Baixo' : 'Normal'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => onEditProduct(p)}
                          className="underline cursor-pointer"
                        >
                          Ajustar
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display text-lg font-semibold">
          {mode === 'reports' ? 'Relatórios de vendas' : 'Visão geral da loja'}
        </h3>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          Indicadores calculados em tempo real a partir dos pedidos e produtos salvos no Firebase.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Faturamento</span>
          </p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums">
            {formatCurrency(stats.revenue)}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
            {stats.validCount} pedido(s) ativo(s)
          </p>
        </div>

        <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <Package className="h-3.5 w-3.5" />
            <span>Pendentes</span>
          </p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums">{stats.pendingOrders}</p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
            {stats.shippedOrReady} enviados / prontos
          </p>
        </div>

        <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <Truck className="h-3.5 w-3.5" />
            <span>Entregas</span>
          </p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums">{stats.deliveryCount}</p>
          <p className="mt-1 flex items-center gap-1 text-[11px]" style={{ color: 'var(--muted)' }}>
            <Store className="h-3 w-3" />
            <span>{stats.pickupCount} retirada(s)</span>
          </p>
        </div>

        <div className="border p-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Estoque baixo</span>
          </p>
          <p className="mt-2 font-mono text-xl font-semibold tabular-nums">
            {stats.lowStock.length + stats.outOfStock.length}
          </p>
          <p className="mt-1 text-[11px]" style={{ color: 'var(--muted)' }}>
            {products.length} peças cadastradas
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="border p-5" style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}>
          <p className="mb-4 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Evolução de vendas (R$)
          </p>
          {stats.chartData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} width={56} />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val) || 0)}
                    contentStyle={{
                      backgroundColor: 'var(--bg)',
                      border: '1px solid var(--border-strong)',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="total" fill="var(--accent)" radius={[0, 0, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-xs" style={{ color: 'var(--muted)' }}>
              Os gráficos serão preenchidos automaticamente conforme os pedidos entrarem.
            </p>
          )}
        </div>

        <div className="border p-5" style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}>
          <p className="mb-4 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            {mode === 'reports' ? 'Faturamento por categoria' : 'Peças mais vendidas'}
          </p>
          {mode === 'reports' ? (
            stats.categoryData.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.categoryData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
                    <YAxis
                      type="category"
                      dataKey="category"
                      width={110}
                      tick={{ fontSize: 11, fill: 'var(--fg)' }}
                    />
                    <Tooltip
                      formatter={(val) => formatCurrency(Number(val) || 0)}
                      contentStyle={{
                        backgroundColor: 'var(--bg)',
                        border: '1px solid var(--border-strong)',
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="total" fill="var(--accent)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs" style={{ color: 'var(--muted)' }}>
                Sem dados suficientes ainda.
              </p>
            )
          ) : (
            <div className="space-y-3">
              {stats.bestSellers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between border-b pb-2.5 last:border-b-0 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {p.category} · {getTotalStock(p)} em estoque
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    {p.soldCount || 0} vend.
                  </span>
                </div>
              ))}
              {stats.bestSellers.length === 0 && (
                <p className="py-12 text-center text-xs" style={{ color: 'var(--muted)' }}>
                  Nenhuma peça cadastrada ainda.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {mode === 'reports' && stats.byPayment.length > 0 && (
        <div className="border p-5" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Pedidos por forma de pagamento
          </p>
          <div className="flex flex-wrap gap-3">
            {stats.byPayment.map(([method, count]) => (
              <div
                key={method}
                className="border px-4 py-2 text-xs"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <span className="font-mono font-semibold">{method}</span>: {count} pedido(s)
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
