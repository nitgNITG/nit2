'use client'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { Bars, Card, Delta, Kpi, Table, countryName, flag } from './TrafficParts'
import { readablePath } from '@/lib/readablePath'

type Pair = { key: string; clicks: number; impressions: number; position: number; prevClicks: number; prevImpressions: number }
type Search = {
    configured: boolean; error?: string; site?: string; range?: { startDate: string; endDate: string }
    current?: { clicks: number; impressions: number; position: number }; previous?: { clicks: number; impressions: number; position: number }
    queries?: Pair[]; pages?: Pair[]; countries?: Pair[]
}

export function SetupBox() {
    return (
        <div className='text-sm space-y-2 bg-amber-50 border border-amber-200 rounded-md p-4'>
            <p className='font-semibold'>Search Console is not connected yet.</p>
            <ol className='list-decimal ml-5 space-y-1 text-gray-700'>
                <li>In Google Cloud, create a project (or reuse one) and enable <b>Google Search Console API</b>.</li>
                <li>Create a <b>service account</b> and a JSON key for it.</li>
                <li>In Search Console → Settings → Users and permissions, add the service account&apos;s e-mail as a <b>Restricted</b> user of <code>nitg-eg.com</code>.</li>
                <li>On the server, set <code>GSC_SERVICE_ACCOUNT</code> to the key file base64-encoded (<code>base64 -i key.json</code>), optionally <code>GSC_SITE_URL</code> (default <code>sc-domain:nitg-eg.com</code>), and restart.</li>
            </ol>
        </div>
    )
}

export function SearchPanel({ days }: { days: number }) {
    const [data, setData] = useState<Search | null>(null)
    useEffect(() => {
        setData(null)
        axios.get(`/api/dashboard/search-console?days=${days}`).then((r) => setData(r.data)).catch((e) => setData({ configured: true, error: e?.response?.data?.error ?? 'Request failed' }))
    }, [days])
    if (!data) return <Card title='Google Search'><p className='text-sm text-gray-400'>Loading…</p></Card>
    if (!data.configured) return <Card title='Google Search (Search Console)'><SetupBox /></Card>
    if (data.error) return <Card title='Google Search (Search Console)'><p className='text-sm text-red-600'>{data.error}</p></Card>
    const c = data.current!, p = data.previous!
    return (
        <Card title='Google Search (Search Console)' right={<span className='text-xs text-gray-400'>{data.range?.startDate} → {data.range?.endDate} · {data.site}</span>}>
            <div className='grid grid-cols-2 md:grid-cols-4 gap-3'>
                <Kpi label='Clicks' value={c.clicks} cur={c.clicks} prev={p.clicks} />
                <Kpi label='Impressions' value={c.impressions} cur={c.impressions} prev={p.impressions} />
                <Kpi label='CTR' value={`${c.impressions ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0'}%`} sub='clicks ÷ impressions' />
                <Kpi label='Avg. position' value={c.position || '—'} sub={p.position ? `before: ${p.position}` : ''} />
            </div>
            <div className='grid md:grid-cols-2 gap-6 pt-2'>
                <div><h4 className='text-sm font-semibold mb-2'>Top queries</h4>
                    <Table head={['Query', 'Clicks', 'Impr.', 'Pos.']}>
                        {data.queries!.map((q) => <tr key={q.key}><td className='py-1.5 pr-3 max-w-[16rem] truncate'>{q.key}</td><td className='text-right pr-3'>{q.clicks} <Delta cur={q.clicks} prev={q.prevClicks} /></td><td className='text-right pr-3'>{q.impressions}</td><td className='text-right'>{q.position}</td></tr>)}
                    </Table></div>
                <div><h4 className='text-sm font-semibold mb-2'>Top pages</h4>
                    <Table head={['Page', 'Clicks', 'Impr.', 'Pos.']}>
                        {data.pages!.map((q) => <tr key={q.key}><td className='py-1.5 pr-3 max-w-[16rem] truncate' title={q.key}>{readablePath(q.key.replace(/^https?:\/\/[^/]+/, '')) || '/'}</td><td className='text-right pr-3'>{q.clicks} <Delta cur={q.clicks} prev={q.prevClicks} /></td><td className='text-right pr-3'>{q.impressions}</td><td className='text-right'>{q.position}</td></tr>)}
                    </Table></div>
            </div>
            <div><h4 className='text-sm font-semibold mb-2'>Countries (clicks from Google)</h4>
                <Bars rows={data.countries!.map((q) => ({ label: `${flag(q.key.toUpperCase().slice(0, 2))} ${countryName(q.key.toUpperCase().slice(0, 2))}`, value: q.clicks, extra: <Delta cur={q.clicks} prev={q.prevClicks} /> }))} />
            </div>
        </Card>
    )
}

type IRow = { url: string; path: string; state: 'indexed' | 'not_indexed' | 'unchecked'; coverage: string | null; advice: string; lastCrawlTime: string | null; checkedAt: string | null; googleCanonical: string | null; userCanonical: string | null; error: string | null }
type Idx = { configured: boolean; total: number; indexed: number; notIndexed: number; unchecked: number; rows: IRow[]; indexNow: { id: string; urls: number; sample: string[]; status: number | null; ok: boolean; error: string | null; createdAt: string }[] }

const STATE_STYLE = { indexed: 'bg-green-100 text-green-800', not_indexed: 'bg-red-100 text-red-800', unchecked: 'bg-gray-100 text-gray-600' } as const
const when = (s: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : '—')

export function IndexingPanel() {
    const [data, setData] = useState<Idx | null>(null)
    const [filter, setFilter] = useState<'not_indexed' | 'unchecked' | 'indexed' | 'all'>('not_indexed')
    const [busy, setBusy] = useState(false)
    const [msg, setMsg] = useState('')
    const load = useCallback(() => axios.get('/api/dashboard/indexing').then((r) => setData(r.data)).catch(() => setMsg('Could not load the indexing list.')), [])
    useEffect(() => { load() }, [load])
    const check = async () => {
        setBusy(true); setMsg('')
        try {
            const { data: r } = await axios.post('/api/dashboard/indexing', { limit: 20 })
            setMsg(`Checked ${r.checked}${r.failed ? `, ${r.failed} failed` : ''}. ${r.remaining} URLs not in this batch.`)
            await load()
        } catch (e: any) { setMsg(e?.response?.data?.message ?? 'The check failed.') }
        setBusy(false)
    }
    const rows = useMemo(() => (data?.rows ?? []).filter((r) => filter === 'all' || r.state === filter), [data, filter])
    if (!data) return <Card title='Indexing'><p className='text-sm text-gray-400'>{msg || 'Loading…'}</p></Card>
    const tabs: [typeof filter, string, number][] = [['not_indexed', 'Not indexed', data.notIndexed], ['unchecked', 'Not checked yet', data.unchecked], ['indexed', 'Indexed', data.indexed], ['all', 'All', data.total]]
    return (
        <Card title='Indexing: is every page in Google?' right={
            <button onClick={check} disabled={busy || !data.configured} className='px-3 py-1.5 text-sm font-semibold rounded-md bg-blue-600 text-white disabled:opacity-40'>{busy ? 'Checking…' : 'Check next 20 URLs'}</button>}>
            {!data.configured && <SetupBox />}
            <p className='text-sm text-gray-600'>Every URL in the sitemap, as Google last reported it (URL Inspection API). <b>{data.indexed}</b> indexed · <b className='text-red-600'>{data.notIndexed}</b> not indexed · {data.unchecked} not checked yet · {data.total} total.</p>
            {msg && <p className='text-sm text-blue-700'>{msg}</p>}
            <div className='flex flex-wrap gap-2'>
                {tabs.map(([k, l, n]) => <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1 text-xs font-semibold rounded-full border ${filter === k ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700'}`}>{l} ({n})</button>)}
            </div>
            <Table head={['URL', 'Status — what to do', 'Last crawl', 'Checked']}>
                {rows.slice(0, 200).map((r) => (
                    <tr key={r.url} className='align-top'>
                        <td className='py-2 pr-3 max-w-[18rem] break-all'><a href={r.url} target='_blank' rel='noreferrer' className='text-blue-600 hover:underline'>{r.path}</a></td>
                        <td className='py-2 pr-3 text-left'>
                            <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${STATE_STYLE[r.state]}`}>{r.coverage ?? (r.state === 'unchecked' ? 'Not checked' : '—')}</span>
                            <p className='text-xs text-gray-600 mt-1'>{r.error ? `Check failed: ${r.error}` : r.advice}</p>
                            {r.googleCanonical && r.userCanonical && r.googleCanonical !== r.userCanonical && <p className='text-xs text-amber-700 mt-1 break-all'>Google picked: {readablePath(r.googleCanonical)}</p>}
                        </td>
                        <td className='py-2 pr-3 text-right whitespace-nowrap'>{when(r.lastCrawlTime)}</td>
                        <td className='py-2 text-right whitespace-nowrap'>{when(r.checkedAt)}</td>
                    </tr>
                ))}
            </Table>
            {rows.length > 200 && <p className='text-xs text-gray-400'>Showing 200 of {rows.length}.</p>}
            <div>
                <h4 className='text-sm font-semibold mb-1'>IndexNow pings (Bing, Copilot, Yandex)</h4>
                {data.indexNow.length === 0 ? <p className='text-sm text-gray-400'>None recorded yet. A ping is sent when an article is published, edited or deleted on the live site.</p> : (
                    <Table head={['When', 'URLs', 'Result']}>
                        {data.indexNow.map((p) => <tr key={p.id}><td className='py-1.5 pr-3'>{new Date(p.createdAt).toLocaleString('en-GB')}</td><td className='text-right pr-3' title={p.sample.join('\n')}>{p.urls}</td><td className={`text-right ${p.ok ? 'text-green-600' : 'text-red-600'}`}>{p.ok ? `OK (${p.status})` : `Failed ${p.status ?? ''} ${p.error ?? ''}`}</td></tr>)}
                    </Table>
                )}
            </div>
        </Card>
    )
}
