'use client'
// Sites allowed to run the accessibility widget (nit-a11y), and for how long (admin only).
// A customer adds one <script> line; whether it shows is decided here, from the
// database, by the site's domain: no change at the customer's end. Times are typed and
// shown in Cairo time and stored in UTC.
import React, { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { api, btnGhost, btnPrimary, Card, errorText, inputCls, PageHeader } from '../components/agent/ui'
import { cairoInputToUtc, formatCairo, siteStatus, utcToCairoInput, type SiteStatus } from '@/lib/widgetSiteRules'

type Site = {
    id: string; name: string; domains: string[]; startsAt: string; endsAt: string | null; active: boolean
    options: Record<string, string> | null; tenantSlug: string | null; notes: string | null; lastSeenAt: string | null
}
type Form = {
    id: string; name: string; domains: string; startsAt: string; endsAt: string; active: boolean
    color: string; side: string; lang: string; credit: string; notes: string; otherOptions: Record<string, string>
}

const EMBED = '<script src="https://www.nitg-eg.com/widgets/a11y.js" defer></script>'
const KNOWN_OPTIONS = ['color', 'side', 'lang', 'credit']
const EMPTY: Form = {
    id: '', name: '', domains: '', startsAt: '', endsAt: '', active: true,
    color: '', side: '', lang: '', credit: '', notes: '', otherOptions: {},
}

const STATUS_STYLE: Record<SiteStatus, string> = {
    live: 'bg-green-100 text-green-800',
    scheduled: 'bg-sky-100 text-sky-800',
    expired: 'bg-gray-200 text-gray-700',
    disabled: 'bg-red-100 text-red-700',
}
const STATUS_LABEL: Record<SiteStatus, string> = { live: 'Live', scheduled: 'Scheduled', expired: 'Expired', disabled: 'Disabled' }

function toForm(s: Site): Form {
    const o = s.options ?? {}
    return {
        id: s.id, name: s.name, domains: s.domains.join('\n'), startsAt: utcToCairoInput(s.startsAt), endsAt: utcToCairoInput(s.endsAt),
        active: s.active, color: o.color ?? '', side: o.side ?? '', lang: o.lang ?? '', credit: o.credit ?? '', notes: s.notes ?? '',
        otherOptions: Object.fromEntries(Object.entries(o).filter(([k]) => !KNOWN_OPTIONS.includes(k))),
    }
}

export default function WidgetSitesPage() {
    const [items, setItems] = useState<Site[]>([])
    const [form, setForm] = useState<Form | null>(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [loaded, setLoaded] = useState(false)

    const load = useCallback(async () => {
        const r = await api<{ items: Site[] }>('/api/widgets/a11y/sites')
        setLoaded(true)
        if (!r.ok) return setError(errorText(r))
        setItems(r.data.items)
    }, [])
    useEffect(() => { load() }, [load])

    const save = async () => {
        if (!form) return
        const startsAt = cairoInputToUtc(form.startsAt)
        const endsAt = form.endsAt ? cairoInputToUtc(form.endsAt) : null
        if (!startsAt) return setError('Pick the start date and time (Cairo time).')
        if (form.endsAt && !endsAt) return setError('The end date is not a valid Cairo time.')
        if (endsAt && endsAt <= startsAt) return setError('The end must be after the start.')
        const options: Record<string, string> = { ...form.otherOptions }
        for (const k of KNOWN_OPTIONS) { const v = (form as any)[k].trim(); if (v) options[k] = v }

        setBusy(true)
        setError('')
        const payload = {
            name: form.name, domains: form.domains.split(/[\s,]+/).filter(Boolean), startsAt: startsAt.toISOString(),
            endsAt: endsAt ? endsAt.toISOString() : null, active: form.active,
            options: Object.keys(options).length ? options : null, notes: form.notes.trim() || null,
        }
        const r = await api('/api/widgets/a11y/sites', {
            method: form.id ? 'PATCH' : 'POST',
            body: JSON.stringify(form.id ? { id: form.id, ...payload } : payload),
        })
        setBusy(false)
        if (!r.ok) return setError(errorText(r))
        setForm(null)
        load()
    }

    const toggle = async (s: Site) => {
        setError('')
        const r = await api('/api/widgets/a11y/sites', { method: 'PATCH', body: JSON.stringify({ id: s.id, active: !s.active }) })
        if (!r.ok) return setError(errorText(r))
        load()
    }

    const remove = async (s: Site) => {
        if (!window.confirm(`Delete "${s.name}"? The widget stops showing on its sites. This cannot be undone.`)) return
        setError('')
        const r = await api(`/api/widgets/a11y/sites?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' })
        if (!r.ok) return setError(errorText(r))
        load()
    }

    const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f))
    const now = new Date()

    return (
        <div className='dashboard-container py-5 lg:py-10 space-y-6'>
            <PageHeader title='Accessibility widget — sites' subtitle='المواقع المسموح لها بتشغيل ويدجيت إمكانية الوصول'>
                <button className={btnPrimary} onClick={() => { setError(''); setForm({ ...EMPTY }) }}>Add site</button>
            </PageHeader>
            <p className='text-sm text-gray-600 max-w-3xl'>
                The widget only shows on a site listed here, between its start and end. The customer adds this one line and nothing else;
                switching a site off, or letting its term end, hides the widget there (within an hour at most, as visitors&apos; browsers keep the answer that long).
            </p>
            <code dir='ltr' className='block text-xs bg-gray-100 rounded p-2 w-fit max-w-full overflow-x-auto'>{EMBED}</code>
            {error && <p role='alert' className='text-sm text-red-600'>{error}</p>}

            {form && (
                <Card className='space-y-3'>
                    <h5 className='font-semibold'>{form.id ? 'Edit site' : 'Add site'}</h5>
                    <div className='grid md:grid-cols-2 gap-3'>
                        <label className='text-sm'>Name
                            <input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} />
                        </label>
                        <label className='text-sm'>Domains <span className='text-gray-500'>(one per line; <code>*.example.com</code> for subdomains, <code>localhost</code> for testing)</span>
                            <textarea dir='ltr' rows={3} className={inputCls} value={form.domains} onChange={(e) => set({ domains: e.target.value })} />
                        </label>
                        <label className='text-sm'>From (Cairo time)
                            <input type='datetime-local' className={inputCls} value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
                        </label>
                        <label className='text-sm'>Until (Cairo time) <span className='text-gray-500'>— empty = no end</span>
                            <input type='datetime-local' className={inputCls} value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
                        </label>
                        <label className='text-sm'>Colour <span className='text-gray-500'>(default for the site; its own tag wins)</span>
                            <input dir='ltr' className={inputCls} placeholder='#1F7361' value={form.color} onChange={(e) => set({ color: e.target.value })} />
                        </label>
                        <div className='grid grid-cols-3 gap-3'>
                            <label className='text-sm'>Side
                                <select className={inputCls} value={form.side} onChange={(e) => set({ side: e.target.value })}>
                                    <option value=''>default</option><option value='start'>start</option><option value='end'>end</option>
                                    <option value='left'>left</option><option value='right'>right</option>
                                </select>
                            </label>
                            <label className='text-sm'>Language
                                <select className={inputCls} value={form.lang} onChange={(e) => set({ lang: e.target.value })}>
                                    <option value=''>auto</option><option value='ar'>ar</option><option value='en'>en</option>
                                </select>
                            </label>
                            <label className='text-sm'>N.I.T credit
                                <select className={inputCls} value={form.credit} onChange={(e) => set({ credit: e.target.value })}>
                                    <option value=''>shown</option><option value='off'>hidden</option>
                                </select>
                            </label>
                        </div>
                        <label className='text-sm md:col-span-2'>Notes (private)
                            <textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
                        </label>
                        <label className='text-sm flex items-center gap-2'>
                            <input type='checkbox' checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
                            Switched on (turn off to stop it now, whatever the dates say)
                        </label>
                    </div>
                    <div className='flex gap-2'>
                        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
                        <button className={btnGhost} onClick={() => { setForm(null); setError('') }}>Cancel</button>
                    </div>
                </Card>
            )}

            <Card className='overflow-x-auto'>
                <table className='w-full text-sm'>
                    <thead>
                        <tr className='text-left text-gray-500 border-b'>
                            <th className='py-2 pe-3'>Name</th><th className='pe-3'>Domains</th><th className='pe-3'>From</th><th className='pe-3'>Until</th>
                            <th className='pe-3'>Status</th><th className='pe-3'>Last seen</th><th className='pe-3'>Notes</th><th />
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((s) => {
                            const status = siteStatus(s, now)
                            return (
                                <tr key={s.id} className='border-b last:border-0 align-top'>
                                    <td className='py-2 pe-3 font-medium'>{s.name}</td>
                                    <td dir='ltr' className='pe-3'>{s.domains.join(', ')}</td>
                                    <td className='pe-3 whitespace-nowrap'>{formatCairo(s.startsAt)}</td>
                                    <td className='pe-3 whitespace-nowrap'>{s.endsAt ? formatCairo(s.endsAt) : 'No end'}</td>
                                    <td className='pe-3'><span className={clsx('px-2 py-0.5 rounded text-xs font-medium', STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span></td>
                                    <td className='pe-3 whitespace-nowrap'>{s.lastSeenAt ? formatCairo(s.lastSeenAt) : 'Never'}</td>
                                    <td className='pe-3 max-w-56 text-gray-600'>{s.notes ?? ''}</td>
                                    <td className='whitespace-nowrap space-x-2'>
                                        <button className={btnGhost} onClick={() => { setError(''); setForm(toForm(s)) }}>Edit</button>
                                        <button className={btnGhost} onClick={() => toggle(s)}>{s.active ? 'Switch off' : 'Switch on'}</button>
                                        <button className={btnGhost} onClick={() => remove(s)}>Delete</button>
                                    </td>
                                </tr>
                            )
                        })}
                        {loaded && items.length === 0 && <tr><td colSpan={8} className='py-6 text-center text-gray-500'>No sites yet.</td></tr>}
                    </tbody>
                </table>
            </Card>
        </div>
    )
}
