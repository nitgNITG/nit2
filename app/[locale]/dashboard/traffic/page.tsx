'use client'
import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { summarizeChanges, type TrafficStats } from '@/lib/trafficStats'
import { readablePath as pagePath } from '@/lib/readablePath'
import { Bars, Card, DailyChart, Delta, GROUP_COLOR, GROUP_LABEL, Kpi, Table, countryName, flag } from '../components/TrafficParts'
import { IndexingPanel, SearchPanel } from '../components/SearchPanels'

type Traffic = TrafficStats & {
    changes: { totalDelta: number; totalPct: number | null; movers: { dimension: 'source' | 'group' | 'country' | 'landing'; key: string; current: number; previous: number; delta: number }[] }
    leads: { current: Record<string, number>; previous: Record<string, number>; bySource: Record<string, number> }
    articlesPublished: { slug: string | null; title: string; publishedAt: string }[]
    truncated: boolean
}
const LEAD_LABEL: Record<string, string> = { whatsapp_click: 'WhatsApp clicks', phone_click: 'Phone clicks', contact_submit: 'Contact forms', quote_submit: 'Quote forms' }
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)

export default function TrafficPage() {
    const [days, setDays] = useState(28)
    const [data, setData] = useState<Traffic | null>(null)
    const [error, setError] = useState('')
    useEffect(() => {
        setData(null); setError('')
        axios.get(`/api/dashboard/traffic?days=${days}`).then((r) => setData(r.data)).catch(() => setError('Could not load traffic.'))
    }, [days])

    const cmp = !!data?.comparable
    return (
        <div className='dashboard-container py-5 lg:py-10 space-y-6'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <div>
                    <h4 className='font-bold text-lg md:text-xl lg:text-2xl'>📈 Traffic &amp; Search</h4>
                    <p className='text-sm text-gray-500'>Who visits, from where, why it moved, and whether Google has every page.</p>
                </div>
                <div className='flex gap-2'>
                    {[7, 28, 90].map((d) => <button key={d} onClick={() => setDays(d)} className={`px-3 py-1.5 text-sm font-semibold rounded-md border ${days === d ? 'bg-blue-600 text-white border-blue-600' : 'bg-white'}`}>{d} days</button>)}
                </div>
            </div>
            {error && <p className='text-red-600'>{error}</p>}
            {!data && !error && <div className='h-40 bg-slate-100 animate-pulse rounded-lg' />}
            {data && (<>
                <div className='grid grid-cols-2 md:grid-cols-4 gap-3'>
                    <Kpi label='Visits' value={data.current.visits} cur={data.current.visits} prev={data.previous.visits} show={cmp} />
                    <Kpi label='Page views' value={data.current.pageviews} cur={data.current.pageviews} prev={data.previous.pageviews} show={cmp} />
                    <Kpi label='From AI assistants' value={data.groups.find((g) => g.key === 'ai')?.current ?? 0} cur={data.groups.find((g) => g.key === 'ai')?.current ?? 0} prev={data.groups.find((g) => g.key === 'ai')?.previous ?? 0} show={cmp} />
                    <Kpi label='Leads (clicks + forms)' value={sum(data.leads.current)} cur={sum(data.leads.current)} prev={sum(data.leads.previous)} show={cmp} />
                </div>

                <Card title='Why did it move?'>
                    <ul className='text-sm space-y-1 list-disc ml-5'>
                        {summarizeChanges(data, data.changes, data.articlesPublished).map((l, i) => <li key={i}>{l}</li>)}
                    </ul>
                    <p className='text-xs text-gray-400'>Counted by this site&apos;s own tracker (anonymous: no IP, cookie or user agent is stored; crawlers and Do-Not-Track visitors are skipped). Search-engine data below comes from Google. {data.truncated && 'Showing the newest rows only: the period is larger than the cap.'}</p>
                </Card>

                <Card title={`Visits per day (last ${days} days)`}><DailyChart data={data.daily} valueKey='visits' label='Visits per day' /></Card>

                <div className='grid lg:grid-cols-2 gap-6'>
                    <Card title='Where visits come from'>
                        <Bars rows={data.groups.map((g) => ({ label: GROUP_LABEL[g.key] ?? g.key, value: g.current, color: GROUP_COLOR[g.key], extra: <Delta cur={g.current} prev={g.previous} show={cmp} /> }))} />
                        <Table head={['Source', 'Visits', 'Change']}>
                            {data.sources.map((s) => <tr key={s.key}><td className='py-1.5 pr-3'>{s.key} <span className='text-xs text-gray-400'>{GROUP_LABEL[s.group] ?? s.group}</span></td><td className='text-right pr-3'>{s.current}</td><td className='text-right'><Delta cur={s.current} prev={s.previous} show={cmp} /></td></tr>)}
                        </Table>
                    </Card>
                    <Card title='Countries'>
                        <Bars rows={data.countries.map((c) => ({ label: `${flag(c.key)} ${countryName(c.key)}`, value: c.current, extra: <Delta cur={c.current} prev={c.previous} show={cmp} /> }))} />
                        <p className='text-xs text-gray-400'>Country comes from Cloudflare&apos;s request header; &quot;Unknown&quot; means it did not send one.</p>
                    </Card>
                </div>

                <div className='grid lg:grid-cols-2 gap-6'>
                    <Card title='Landing pages (where visits start)'>
                        <Table head={['Page', 'Visits', 'Change']}>
                            {data.landing.map((p) => <tr key={p.key}><td className='py-1.5 pr-3 max-w-[18rem] truncate' title={pagePath(p.key)}>{pagePath(p.key)}</td><td className='text-right pr-3'>{p.current}</td><td className='text-right'><Delta cur={p.current} prev={p.previous} show={cmp} /></td></tr>)}
                        </Table>
                    </Card>
                    <Card title='Most viewed pages'>
                        <Table head={['Page', 'Views', 'Change']}>
                            {data.pages.map((p) => <tr key={p.key}><td className='py-1.5 pr-3 max-w-[18rem] truncate' title={pagePath(p.key)}>{pagePath(p.key)}</td><td className='text-right pr-3'>{p.current}</td><td className='text-right'><Delta cur={p.current} prev={p.previous} show={cmp} /></td></tr>)}
                        </Table>
                    </Card>
                </div>

                <Card title='Leads in this period'>
                    <div className='grid md:grid-cols-2 gap-6'>
                        <Bars rows={Object.keys(LEAD_LABEL).map((k) => ({ label: LEAD_LABEL[k], value: data.leads.current[k] ?? 0, extra: <Delta cur={data.leads.current[k] ?? 0} prev={data.leads.previous[k] ?? 0} show={cmp} /> }))} color='bg-green-500' />
                        <div><h4 className='text-sm font-semibold mb-2'>…by where they came from</h4>
                            <Bars rows={Object.entries(data.leads.bySource).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }))} color='bg-green-500' /></div>
                    </div>
                </Card>
            </>)}

            <SearchPanel days={days} />
            <IndexingPanel />
        </div>
    )
}
