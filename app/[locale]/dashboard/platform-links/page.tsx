/* eslint-disable @next/next/no-img-element */
'use client'
import React, { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { LuArrowDown, LuArrowUp, LuFileDown, LuGripVertical, LuPencil, LuPlus, LuTrash2, LuX } from 'react-icons/lu'
import { CATEGORIES, COUNTRIES, MAX_DESCRIPTION, MAX_NAME, MAX_PARTNER, type PlatformLinkRow } from '@/lib/platformLinks'

const errorText = (error: unknown) =>
    (axios.isAxiosError(error) && error.response?.data?.message) || 'There is an Error'

const PlatformLinksPage = ({ params: { locale } }: { params: { locale: string } }) => {
    const [platforms, setPlatforms] = useState<PlatformLinkRow[] | null>(null)
    const [loadError, setLoadError] = useState('')
    // null: form closed; 'new': adding; otherwise the platform being edited.
    const [editing, setEditing] = useState<PlatformLinkRow | 'new' | null>(null)
    const [dragId, setDragId] = useState('')
    const [busy, setBusy] = useState(false)
    // Which category leads the exported PDF ('' = the saved order as is).
    const [first, setFirst] = useState('')

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get('/api/platform-links?all=1')
            setPlatforms(data.platforms)
            setLoadError('')
        } catch (error) {
            setLoadError(errorText(error))
        }
    }, [])
    useEffect(() => { load() }, [load])

    const move = async (id: string, to: number) => {
        if (!platforms || busy) return
        const from = platforms.findIndex((p) => p.id === id)
        if (from < 0 || to < 0 || to >= platforms.length || from === to) return
        const next = [...platforms]
        next.splice(to, 0, ...next.splice(from, 1))
        setPlatforms(next)
        setBusy(true)
        try {
            await axios.put('/api/platform-links/reorder', { ids: next.map((p) => p.id) })
        } catch (error) {
            toast.error(errorText(error))
            await load()
        }
        setBusy(false)
    }

    const remove = async (p: PlatformLinkRow) => {
        if (!window.confirm(`Delete "${p.nameEn || p.nameAr}"?`)) return
        try {
            const { data } = await axios.delete(`/api/platform-links/${p.id}`)
            toast.success(data.message)
        } catch (error) {
            toast.error(errorText(error))
        }
        await load()
    }

    return (
        <div className='dashboard-container py-5 lg:py-10 space-y-6'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <div>
                    <h4 className='font-bold text-lg md:text-xl lg:text-2xl'>Our Projects</h4>
                    <p className='text-sm text-gray-500'>Drag or use the arrows: this order is used on the website and in the PDF. Videos and service pages are under “Videos & details”.</p>
                </div>
                <div className='flex flex-wrap items-center gap-2'>
                    <label className='flex items-center gap-2 text-sm font-semibold text-gray-600'>
                        PDF order
                        <select value={first} onChange={(e) => setFirst(e.target.value)} className='rounded-md border bg-white px-2 py-2'>
                            <option value=''>As listed</option>
                            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.en} first</option>)}
                        </select>
                    </label>
                    {['ar', 'en'].map((lang) => (
                        <a key={lang} href={`/${lang}/our-projects/document${first ? `?first=${first}` : ''}`} target='_blank' rel='noreferrer'
                            className='inline-flex items-center gap-2 rounded-md border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50'>
                            <LuFileDown aria-hidden /> PDF {lang === 'ar' ? 'عربي' : 'English'}
                        </a>
                    ))}
                    <a href={`/${locale}/dashboard/projects`} className='rounded-md border px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50'>Videos & details</a>
                    <a href={`/${locale}/dashboard/types`} className='rounded-md border px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50'>Types (filter)</a>
                    <a href={`/${locale}/our-projects`} target='_blank' rel='noreferrer' className='rounded-md border px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50'>View page</a>
                    <button onClick={() => setEditing('new')} className='inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800'>
                        <LuPlus aria-hidden /> Add project
                    </button>
                </div>
            </div>

            {loadError ? (
                <div className='rounded-md bg-red-50 p-4 text-sm text-red-700'>
                    {loadError} <button onClick={load} className='font-semibold underline'>Try again</button>
                </div>
            ) : platforms === null ? (
                <p className='text-sm text-gray-500'>Loading…</p>
            ) : platforms.length === 0 ? (
                <p className='rounded-md bg-white p-8 text-center text-sm text-gray-500'>No projects yet</p>
            ) : (
                <ul className='space-y-2'>
                    {platforms.map((p, i) => (
                        <li key={p.id} draggable
                            onDragStart={() => setDragId(p.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => { e.preventDefault(); move(dragId, i) }}
                            className='flex items-center gap-3 rounded-lg border bg-white p-3'>
                            <LuGripVertical aria-hidden className='shrink-0 cursor-grab text-gray-400' />
                            <span className='w-6 shrink-0 text-center text-sm text-gray-400'>{i + 1}</span>
                            <img src={p.img} alt='' className='size-14 shrink-0 rounded-md bg-gray-100 object-contain' />
                            <div className='min-w-0 flex-1'>
                                <p className='truncate font-semibold' dir='auto'>{p.nameAr}</p>
                                <p className='truncate text-xs text-gray-500'>
                                    {p.types?.length ? p.types.join(', ') : <span className='rounded bg-red-100 px-1.5 text-red-800'>No type</span>}{' · '}
                                    {[p.webUrl && 'Web', p.androidUrl && 'Android', p.iosUrl && 'iOS'].filter(Boolean).join(' · ') || 'No links'}
                                    {!p.visible && <span className='ms-2 rounded bg-amber-100 px-1.5 text-amber-800'>Hidden</span>}
                                </p>
                            </div>
                            <button aria-label={`Move ${p.nameAr} up`} disabled={i === 0 || busy} onClick={() => move(p.id, i - 1)} className='rounded p-2 hover:bg-gray-100 disabled:opacity-30'><LuArrowUp /></button>
                            <button aria-label={`Move ${p.nameAr} down`} disabled={i === platforms.length - 1 || busy} onClick={() => move(p.id, i + 1)} className='rounded p-2 hover:bg-gray-100 disabled:opacity-30'><LuArrowDown /></button>
                            <button aria-label={`Edit ${p.nameAr}`} onClick={() => setEditing(p)} className='rounded p-2 text-blue-600 hover:bg-blue-50'><LuPencil /></button>
                            <button aria-label={`Delete ${p.nameAr}`} onClick={() => remove(p)} className='rounded p-2 text-red-600 hover:bg-red-50'><LuTrash2 /></button>
                        </li>
                    ))}
                </ul>
            )}

            {editing && (
                <PlatformForm platform={editing === 'new' ? null : editing}
                    close={() => setEditing(null)}
                    saved={async () => { setEditing(null); await load() }} />
            )}
        </div>
    )
}

const FIELD = 'w-full rounded-md border px-3 py-2 text-sm'

function PlatformForm({ platform, close, saved }: { platform: PlatformLinkRow | null; close: () => void; saved: () => void }) {
    const [saving, setSaving] = useState(false)
    const [preview, setPreview] = useState(platform?.img ?? '')
    const [types, setTypes] = useState<{ value: string; labelEn: string }[]>([])
    // Kept in state, so saving before the list of types arrives never drops them.
    const [picked, setPicked] = useState<string[]>(platform?.types ?? [])
    useEffect(() => {
        axios.get('/api/project-type').then(({ data }) => setTypes(data.types ?? [])).catch((error) => toast.error(errorText(error)))
    }, [])

    const submit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        form.set('visible', form.get('visible') ? 'true' : 'false')
        form.delete('type')
        form.set('types', JSON.stringify(picked))
        setSaving(true)
        try {
            const { data } = platform
                ? await axios.put(`/api/platform-links/${platform.id}`, form)
                : await axios.post('/api/platform-links', form)
            toast.success(data.message)
            saved()
        } catch (error) {
            toast.error(errorText(error))
            setSaving(false)
        }
    }

    const input = (name: keyof PlatformLinkRow, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <label className='block space-y-1 text-sm font-medium'>
            <span>{label}</span>
            <input name={name} defaultValue={(platform?.[name] as string) ?? ''} className={FIELD} {...extra} />
        </label>
    )
    const area = (name: 'descriptionAr' | 'descriptionEn', label: string, dir: string, required = false) => (
        <label className='block space-y-1 text-sm font-medium'>
            <span>{label} <span className='text-gray-400'>(max {MAX_DESCRIPTION})</span></span>
            <textarea name={name} dir={dir} required={required} rows={3} maxLength={MAX_DESCRIPTION} defaultValue={platform?.[name] ?? ''} className={FIELD} />
        </label>
    )

    return (
        <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4'>
            <form onSubmit={submit} className='max-h-[95svh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-lg bg-white p-5'>
                <div className='flex items-center justify-between'>
                    <h6 className='font-bold'>{platform ? 'Edit project' : 'Add project'}</h6>
                    <button type='button' aria-label='Close' onClick={close}><LuX className='size-5' /></button>
                </div>
                <div className='grid gap-4 md:grid-cols-2'>
                    {input('nameAr', 'Name (Arabic)', { required: true, dir: 'rtl', maxLength: MAX_NAME })}
                    {input('nameEn', 'Name (English)', { maxLength: MAX_NAME })}
                    {area('descriptionAr', 'Description (Arabic)', 'rtl', true)}
                    {area('descriptionEn', 'Description (English)', 'ltr')}
                </div>
                <fieldset className='space-y-1 text-sm font-medium'>
                    <legend>Types <span className='text-gray-400'>(the page filter; lms and ecommerce also set the badge)</span></legend>
                    <div className='flex flex-wrap gap-3'>
                        {types.map((t) => (
                            <label key={t.value} className='flex items-center gap-1.5 rounded-md border px-3 py-1.5'>
                                <input type='checkbox' name='type' value={t.value} checked={picked.includes(t.value)}
                                    onChange={(e) => setPicked(e.target.checked ? [...picked, t.value] : picked.filter((v) => v !== t.value))} />
                                {t.labelEn}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <div className='grid gap-4 md:grid-cols-2'>
                    <label className='block space-y-1 text-sm font-medium'>
                        <span>Client country (optional)</span>
                        <select name='country' defaultValue={platform?.country ?? ''} className={FIELD}>
                            <option value=''>—</option>
                            {Object.entries(COUNTRIES).map(([code, c]) => <option key={code} value={code}>{c.en} — {c.ar}</option>)}
                        </select>
                    </label>
                    <label className='block space-y-1 text-sm font-medium'>
                        <span>Status</span>
                        <select name='status' defaultValue={platform?.status ?? 'live'} className={FIELD}>
                            <option value='live'>Live</option>
                            <option value='development'>Under development</option>
                        </select>
                    </label>
                    {input('partnerAr', 'Partner / entity (Arabic, optional)', { dir: 'rtl', maxLength: MAX_PARTNER })}
                    {input('partnerEn', 'Partner / entity (English, optional)', { maxLength: MAX_PARTNER })}
                </div>
                <label className='block space-y-1 text-sm font-medium'>
                    <span>Image {platform && <span className='text-gray-400'>(leave empty to keep)</span>}</span>
                    <input type='file' name='img' accept='image/*' required={!platform} className={FIELD}
                        onChange={(e) => e.target.files?.[0] && setPreview(URL.createObjectURL(e.target.files[0]))} />
                </label>
                {preview && <img src={preview} alt='' className='h-32 w-full rounded-md bg-gray-100 object-contain' />}
                {input('webUrl', 'Website link (optional)', { inputMode: 'url', placeholder: 'https://…' })}
                {input('androidUrl', 'Android link (optional)', { inputMode: 'url', placeholder: 'https://play.google.com/…' })}
                {input('iosUrl', 'iOS link (optional)', { inputMode: 'url', placeholder: 'https://apps.apple.com/…' })}
                <label className='flex items-center gap-2 text-sm font-medium'>
                    <input type='checkbox' name='visible' defaultChecked={platform?.visible ?? true} />
                    Show on the website and in the PDF
                </label>
                <button disabled={saving} className='w-full rounded-md bg-emerald-700 py-2 font-semibold text-white disabled:opacity-60'>
                    {saving ? 'Saving…' : 'Save'}
                </button>
            </form>
        </div>
    )
}

export default PlatformLinksPage
