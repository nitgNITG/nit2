'use client'
import React from 'react'

// Small shared pieces of the Traffic & Search page.

export const GROUP_LABEL: Record<string, string> = {
    search: 'Search engines', social: 'Social', ai: 'AI assistants', paid: 'Paid ads', referral: 'Other sites', direct: 'Direct',
}
export const GROUP_COLOR: Record<string, string> = {
    search: 'bg-blue-500', social: 'bg-pink-500', ai: 'bg-violet-500', paid: 'bg-amber-500', referral: 'bg-teal-500', direct: 'bg-gray-400',
}

const countryNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null
export const flag = (cc: string) => /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...cc.split('').map((c) => 127397 + c.charCodeAt(0))) : '🌐'
export const countryName = (cc: string) => {
    if (cc === '??') return 'Unknown'
    try { return countryNames?.of(cc) ?? cc } catch { return cc }
}

export function Delta({ cur, prev, show = true, inverse = false }: { cur: number; prev: number; show?: boolean; inverse?: boolean }) {
    if (!show) return <span className='text-gray-300'>—</span>
    const d = cur - prev
    if (d === 0) return <span className='text-gray-400'>0</span>
    const good = inverse ? d < 0 : d > 0
    const pct = prev > 0 ? ` (${d > 0 ? '+' : ''}${Math.round((d / prev) * 100)}%)` : ''
    return <span className={good ? 'text-green-600' : 'text-red-600'}>{d > 0 ? '▲' : '▼'} {Math.abs(d)}{pct}</span>
}

export function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
    return (
        <section className='bg-white border rounded-lg shadow-sm p-4 space-y-3'>
            <div className='flex items-center justify-between gap-3'>
                <h3 className='font-bold text-base'>{title}</h3>
                {right}
            </div>
            {children}
        </section>
    )
}

export function Kpi({ label, value, cur, prev, show, sub }: { label: string; value: React.ReactNode; cur?: number; prev?: number; show?: boolean; sub?: string }) {
    return (
        <div className='bg-white border rounded-lg shadow-sm p-4'>
            <p className='text-xs font-semibold text-gray-500 uppercase tracking-wide'>{label}</p>
            <p className='text-3xl font-bold text-blue-600 mt-1'>{value}</p>
            <p className='text-xs mt-1 h-4'>{cur !== undefined && prev !== undefined ? <Delta cur={cur} prev={prev} show={show} /> : sub}</p>
        </div>
    )
}

export function Bars({ rows, color = 'bg-blue-500' }: { rows: { label: React.ReactNode; value: number; extra?: React.ReactNode; color?: string }[]; color?: string }) {
    const max = Math.max(1, ...rows.map((r) => r.value))
    if (!rows.length) return <p className='text-sm text-gray-400'>No data yet.</p>
    return (
        <ul className='space-y-2'>
            {rows.map((r, i) => (
                <li key={i} className='flex items-center gap-3 text-sm'>
                    <span className='w-36 shrink-0 truncate font-medium'>{r.label}</span>
                    <div className='flex-1 h-3 bg-gray-100 rounded-full overflow-hidden'>
                        <div className={`h-full rounded-full ${r.color ?? color}`} style={{ width: `${Math.round((r.value / max) * 100)}%` }} />
                    </div>
                    <span className='w-10 text-right font-bold shrink-0'>{r.value}</span>
                    <span className='w-24 text-right text-xs shrink-0'>{r.extra}</span>
                </li>
            ))}
        </ul>
    )
}

export function DailyChart({ data, valueKey, label }: { data: { date: string; [k: string]: number | string }[]; valueKey: string; label: string }) {
    const max = Math.max(1, ...data.map((d) => Number(d[valueKey]) || 0))
    return (
        <div>
            <div className='flex items-end gap-[2px] h-32' role='img' aria-label={label}>
                {data.map((d) => {
                    const v = Number(d[valueKey]) || 0
                    return <div key={d.date} title={`${d.date}: ${v}`} className='flex-1 bg-blue-500/80 hover:bg-blue-600 rounded-t' style={{ height: `${Math.max(v ? 4 : 1, Math.round((v / max) * 100))}%` }} />
                })}
            </div>
            <div className='flex justify-between text-[10px] text-gray-400 mt-1'><span>{data[0]?.date}</span><span>{data.at(-1)?.date}</span></div>
        </div>
    )
}

export function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
    return (
        <div className='overflow-x-auto'>
            <table className='w-full text-sm'>
                <thead><tr className='text-left text-xs text-gray-500 border-b'>{head.map((h, i) => <th key={i} className={`py-1.5 pr-3 font-semibold ${i > 0 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
                <tbody className='divide-y'>{children}</tbody>
            </table>
        </div>
    )
}
