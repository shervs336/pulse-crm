export const money = (n: number, compact = false) =>
  compact && Math.abs(n) >= 10000
    ? '$' + (n / 1000).toLocaleString('en-US', { maximumFractionDigits: n >= 1e6 ? 0 : 1 }) + 'k'
    : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export const uid = () => Math.random().toString(36).slice(2, 10)

export const daysAgo = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)

export function downloadCsv(filename: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return
  const headers = Object.keys(rows[0])
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h] ?? '')).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

export const COMPANY = { name: 'Lumen Analytics', product: 'Pulse CRM' }
