'use client'
import axios from 'axios'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
    LuCheck, LuCopy, LuExternalLink, LuFileArchive, LuFolderUp, LuMonitorSmartphone, LuTrash2, LuUpload, LuX,
} from 'react-icons/lu'
import DailogDelete from './DailogDelete'
import { batches, folderLinks, isSlug, MAX_FILE_BYTES, prepareFiles, projectUrl, toSlug, type UiProject } from '@/lib/uiProjects/shared'

type Picked = { source: string; files: { path: string; data: Blob }[]; skipped: number }

const fmtBytes = (n: number) =>
    n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`
const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const errMsg = (e: unknown, fallback: string) =>
    (axios.isAxiosError(e) && (e.response?.data as { message?: string })?.message) ||
    (axios.isAxiosError(e) && e.response?.status === 413 ? 'A file is too large for the server.' : '') ||
    fallback

// Reads what was dropped on the page: one ZIP file, or folders/files (walked
// recursively, keeping their paths). Entries must be taken from the DataTransfer
// before the first await, while the browser still lets the page read it.
type Dropped = { zip: File } | { source: string; files: { path: string; data: Blob }[] }
async function readDrop(dt: DataTransfer): Promise<Dropped | null> {
    const entries = Array.from(dt.items)
        .map((i) => (i.kind === 'file' ? i.webkitGetAsEntry() : null))
        .filter((e): e is FileSystemEntry => !!e)
    if (!entries.length) return null
    if (entries.length === 1 && entries[0].isFile && /\.zip$/i.test(entries[0].name)) return { zip: dt.files[0] }
    const files: { path: string; data: Blob }[] = []
    const walk = async (entry: FileSystemEntry): Promise<void> => {
        if (entry.isFile) {
            const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej))
            files.push({ path: entry.fullPath.replace(/^\/+/, ''), data: file })
        } else if (entry.isDirectory) {
            const reader = (entry as FileSystemDirectoryEntry).createReader()
            // readEntries returns the folder in chunks; an empty chunk means done.
            for (;;) {
                const chunk = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
                if (!chunk.length) break
                for (const e of chunk) await walk(e)
            }
        }
    }
    for (const e of entries) await walk(e)
    const source = entries.length === 1 ? `${entries[0].name}${entries[0].isDirectory ? '/' : ''}` : `${entries.length} items`
    return { source, files }
}

function CopyButton({ text, label = 'Copy link' }: { text: string; label?: string }) {
    const [done, setDone] = useState(false)
    return (
        <button
            type='button'
            title={label}
            aria-label={label}
            onClick={async () => {
                await navigator.clipboard.writeText(text)
                setDone(true)
                setTimeout(() => setDone(false), 1500)
            }}
            className='inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
        >
            {done ? <LuCheck className='size-3.5 text-emerald-600' /> : <LuCopy className='size-3.5' />}
            {done ? 'Copied' : 'Copy'}
        </button>
    )
}

function ProjectCard({ p, origin, onReplace, onDelete }: { p: UiProject; origin: string; onReplace: () => void; onDelete: () => void }) {
    const links = folderLinks(p.pages)
    const folders = new Map<string, string[]>()
    for (const page of p.pages) {
        const folder = page.includes('/') ? page.slice(0, page.indexOf('/')) : '(root)'
        folders.set(folder, [...(folders.get(folder) ?? []), page])
    }
    return (
        <li className='bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-4'>
            <div className='flex flex-col sm:flex-row sm:items-start justify-between gap-3'>
                <div>
                    <h4 className='font-bold text-gray-900 text-lg'>{p.slug}</h4>
                    <p className='text-xs text-gray-500 mt-0.5'>
                        Updated {fmtDate(p.updatedAt)} · {p.files} files · {fmtBytes(p.bytes)} · {p.pages.length} pages
                    </p>
                </div>
                <div className='flex items-center gap-2'>
                    <button type='button' onClick={onReplace}
                        className='inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700'>
                        <LuUpload className='size-3.5' /> Upload new version
                    </button>
                    <button type='button' onClick={onDelete} aria-label={`Delete ${p.slug}`} title='Delete'
                        className='inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-2 rounded-lg text-red-600 hover:bg-red-50'>
                        <LuTrash2 className='size-4' />
                    </button>
                </div>
            </div>

            {/* One ready link per folder: send the guest link to one person, the student link to another. */}
            <ul className='space-y-2'>
                {links.map(({ folder, page }) => {
                    const url = projectUrl(origin, p.slug, page)
                    return (
                        <li key={folder || '(root)'} className='flex flex-col sm:flex-row gap-2 sm:items-center bg-emerald-50/60 border border-emerald-100 rounded-lg p-2.5'>
                            <span className='shrink-0 sm:w-24 text-xs font-semibold text-emerald-900 bg-emerald-100 rounded-md px-2 py-1 w-fit truncate'>
                                {folder || 'main'}
                            </span>
                            <a href={url} target='_blank' rel='noreferrer' dir='ltr'
                                className='flex-1 min-w-0 truncate text-sm font-medium text-emerald-800 hover:underline'>{url}</a>
                            <div className='flex gap-2 shrink-0'>
                                <CopyButton text={url} label={`Copy the ${folder || 'main'} link`} />
                                <a href={url} target='_blank' rel='noreferrer' aria-label={`Open the ${folder || 'main'} link`}
                                    className='inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white'>
                                    <LuExternalLink className='size-3.5' /> Open
                                </a>
                            </div>
                        </li>
                    )
                })}
            </ul>

            <p className='text-xs font-medium text-gray-500'>All pages</p>
            <div className='space-y-2'>
                {Array.from(folders).map(([folder, pages]) => (
                    <details key={folder} className='group rounded-lg border border-gray-100'>
                        <summary className='cursor-pointer select-none px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg'>
                            {folder} <span className='text-gray-400 font-normal'>· {pages.length} pages</span>
                        </summary>
                        <ul className='px-3 pb-2 divide-y divide-gray-100'>
                            {pages.map((page) => {
                                const url = projectUrl(origin, p.slug, page)
                                return (
                                    <li key={page} className='flex items-center gap-2 py-1.5'>
                                        <a href={url} target='_blank' rel='noreferrer' dir='ltr'
                                            className='flex-1 min-w-0 truncate text-xs text-gray-600 hover:text-emerald-700 hover:underline'>{page}</a>
                                        <CopyButton text={url} />
                                    </li>
                                )
                            })}
                        </ul>
                    </details>
                ))}
            </div>
        </li>
    )
}

const VirtualUiManager = () => {
    const [projects, setProjects] = useState<UiProject[] | null>(null)
    const [loadError, setLoadError] = useState('')
    const [origin, setOrigin] = useState('')
    const [slug, setSlug] = useState('')
    const [picked, setPicked] = useState<Picked | null>(null)
    const [reading, setReading] = useState(false)
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [toDelete, setToDelete] = useState<string | null>(null)
    const [deleting, setDeleting] = useState(false)
    const [dragging, setDragging] = useState(false)
    const zipRef = useRef<HTMLInputElement>(null)
    const folderRef = useRef<HTMLInputElement>(null)
    const formRef = useRef<HTMLDivElement>(null)

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get('/api/ui-projects')
            setProjects(data.projects)
            setLoadError('')
        } catch (e) {
            setLoadError(errMsg(e, 'Could not load the projects.'))
            setProjects([])
        }
    }, [])

    useEffect(() => {
        setOrigin(window.location.origin)
        // React has no prop for folder picking; the attribute is enough for every current browser.
        folderRef.current?.setAttribute('webkitdirectory', '')
        load()
    }, [load])

    const exists = !!projects?.some((p) => p.slug === slug)
    const uploading = !!progress

    const pickZip = async (file: File | undefined) => {
        if (!file) return
        setError('')
        setSuccess('')
        setReading(true)
        try {
            const { unzipSync } = await import('fflate')
            const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
            const all = Object.entries(entries)
                .filter(([name]) => !name.endsWith('/'))
                .map(([name, bytes]) => ({ path: name, data: new Blob([bytes]) }))
            const { files, skipped } = prepareFiles(all)
            setPicked({ source: file.name, files, skipped })
        } catch {
            setError('This file could not be opened as a ZIP.')
        } finally {
            setReading(false)
            if (zipRef.current) zipRef.current.value = ''
        }
    }

    // The project name is never guessed from the folder: folders are usually called
    // "Mockup", and a guessed name would quietly make a new project instead of
    // updating the one whose link the client already has.
    const takeFiles = (source: string, all: { path: string; data: Blob }[]) => {
        setError('')
        setSuccess('')
        const { files, skipped } = prepareFiles(all)
        setPicked({ source, files, skipped })
    }

    const pickFolder = (list: FileList | null) => {
        if (!list?.length) return
        const folder = (list[0].webkitRelativePath || '').split('/')[0] || 'folder'
        takeFiles(`${folder}/`, Array.from(list).map((f) => ({ path: f.webkitRelativePath || f.name, data: f as Blob })))
        if (folderRef.current) folderRef.current.value = ''
    }

    const onDrop = async (e: React.DragEvent) => {
        e.preventDefault()
        setDragging(false)
        if (uploading || reading) return
        try {
            const dropped = await readDrop(e.dataTransfer)
            if (!dropped) return
            if ('zip' in dropped) return pickZip(dropped.zip)
            takeFiles(dropped.source, dropped.files)
        } catch {
            setError('The dropped files could not be read. Try Choose folder instead.')
        }
    }

    const upload = async () => {
        setError('')
        setSuccess('')
        if (!isSlug(slug)) return setError('Write the project name, or pick an existing project to update it.')
        if (!picked) return setError('Choose a ZIP file or a folder first.')
        if (!picked.files.some((f) => /\.html?$/i.test(f.path))) return setError('The folder has no .html page.')
        const big = picked.files.find((f) => f.data.size > MAX_FILE_BYTES)
        if (big) return setError(`${big.path} is larger than 50 MB.`)

        setProgress({ done: 0, total: picked.files.length })
        try {
            const { data } = await axios.post('/api/ui-projects', { slug })
            let done = 0
            for (const batch of batches(picked.files)) {
                const fd = new FormData()
                fd.append('token', data.token)
                for (const f of batch) {
                    fd.append('path', f.path)
                    fd.append('file', f.data, f.path.slice(f.path.lastIndexOf('/') + 1))
                }
                await axios.post('/api/ui-projects/upload', fd)
                done += batch.length
                setProgress({ done, total: picked.files.length })
            }
            const { data: res } = await axios.post('/api/ui-projects/commit', { token: data.token })
            setSuccess(exists
                ? `${res.project.slug} is updated. The link is the same; the client sees the new version when they reload.`
                : `${res.project.slug} is live. Copy its link below.`)
            setPicked(null)
            await load()
        } catch (e) {
            setError(errMsg(e, 'The upload failed. Check your connection and try again.'))
        } finally {
            setProgress(null)
        }
    }

    const remove = async () => {
        if (!toDelete) return
        setDeleting(true)
        try {
            await axios.delete(`/api/ui-projects/${toDelete}`)
            setToDelete(null)
            await load()
        } catch (e) {
            setLoadError(errMsg(e, 'Could not delete the project.'))
            setToDelete(null)
        } finally {
            setDeleting(false)
        }
    }

    const pickedBytes = picked?.files.reduce((n, f) => n + f.data.size, 0) ?? 0
    const pickedPages = picked?.files.filter((f) => /\.html?$/i.test(f.path)).length ?? 0

    return (
        <div className='space-y-6'>
            <div className='flex items-center gap-3 bg-white p-5 rounded-xl border border-gray-200 shadow-sm'>
                <div className='p-2.5 bg-emerald-100 text-emerald-800 rounded-xl'>
                    <LuMonitorSmartphone className='size-6' />
                </div>
                <div>
                    <h3 className='font-bold text-xl text-gray-900'>Virtual UI/UX</h3>
                    <p className='text-xs text-gray-500'>Upload a UI/UX mockup (HTML pages) and send the client its link.</p>
                </div>
            </div>

            <div ref={formRef} className='bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-5'>
                <h4 className='font-bold text-gray-900'>{exists ? 'Upload a new version' : 'Upload a project'}</h4>

                <div className='space-y-1.5'>
                    <label htmlFor='vuiSlug' className='block text-sm font-medium text-gray-700'>Project name in the link</label>
                    <input
                        id='vuiSlug'
                        value={slug}
                        onChange={(e) => setSlug(toSlug(e.target.value))}
                        placeholder='benu'
                        dir='ltr'
                        autoComplete='off'
                        list='vuiProjects'
                        disabled={uploading}
                        className='w-full sm:w-80 px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
                    />
                    <datalist id='vuiProjects'>
                        {projects?.map((p) => <option key={p.slug} value={p.slug} />)}
                    </datalist>
                    <p className='text-xs text-gray-500' dir='ltr'>
                        {projectUrl(origin || 'https://www.nitg-eg.com', slug || 'project-name')}…
                    </p>
                    {!!projects?.length && (
                        <div className='flex flex-wrap items-center gap-1.5 pt-1'>
                            <span className='text-xs text-gray-500'>Update an existing project:</span>
                            {projects.map((p) => (
                                <button key={p.slug} type='button' disabled={uploading} onClick={() => setSlug(p.slug)}
                                    aria-pressed={slug === p.slug}
                                    className={`text-xs px-2.5 py-1 rounded-full border ${slug === p.slug
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white border-gray-200 text-gray-700 hover:border-emerald-500'}`}>
                                    {p.slug}
                                </button>
                            ))}
                        </div>
                    )}
                    {exists && (
                        <p className='text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 sm:w-fit'>
                            {slug} already exists. Uploading replaces all its files; the link stays the same.
                        </p>
                    )}
                </div>

                <div className='space-y-2'>
                    <p className='text-sm font-medium text-gray-700'>Files</p>
                    <div
                        onDragEnter={(e) => { e.preventDefault(); setDragging(true) }}
                        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }}
                        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false) }}
                        onDrop={onDrop}
                        className={`rounded-xl border-2 border-dashed px-4 py-6 text-center space-y-3 transition-colors ${dragging
                            ? 'border-emerald-500 bg-emerald-50'
                            : 'border-gray-200 bg-gray-50/50'}`}
                    >
                    <p className='text-sm text-gray-600'>
                        Drag the whole mockup folder (or a ZIP of it) here, so its shared folders like assets/ come with the pages.
                    </p>
                    <div className='flex flex-wrap justify-center gap-2'>
                        <button type='button' disabled={uploading || reading} onClick={() => zipRef.current?.click()}
                            className='inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium text-sm px-4 py-2.5 rounded-xl border border-gray-200 disabled:opacity-50'>
                            <LuFileArchive className='size-4 text-emerald-600' /> Choose ZIP file
                        </button>
                        <button type='button' disabled={uploading || reading} onClick={() => folderRef.current?.click()}
                            className='inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium text-sm px-4 py-2.5 rounded-xl border border-gray-200 disabled:opacity-50'>
                            <LuFolderUp className='size-4 text-emerald-600' /> Choose folder
                        </button>
                        <input ref={zipRef} type='file' accept='.zip,application/zip' hidden onChange={(e) => pickZip(e.target.files?.[0])} />
                        <input ref={folderRef} type='file' multiple hidden onChange={(e) => pickFolder(e.target.files)} />
                    </div>
                    </div>
                    {reading && <p className='text-xs text-gray-500'>Opening the ZIP…</p>}
                    {picked && (
                        <div className='flex items-start justify-between gap-3 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2.5 sm:w-fit'>
                            <div className='text-sm'>
                                <p className='font-medium text-gray-800' dir='ltr'>{picked.source}</p>
                                <p className='text-xs text-gray-500'>
                                    {picked.files.length} files · {fmtBytes(pickedBytes)} · {pickedPages} pages
                                    {picked.skipped > 0 && ` · ${picked.skipped} skipped (hidden or unsupported files)`}
                                </p>
                            </div>
                            {!uploading && (
                                <button type='button' onClick={() => setPicked(null)} aria-label='Remove the chosen files'
                                    className='p-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-200'>
                                    <LuX className='size-4' />
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {progress && (
                    <div className='space-y-1.5 sm:w-96' role='status'>
                        <div className='h-2 rounded-full bg-gray-100 overflow-hidden'>
                            <div className='h-full bg-emerald-600 transition-all' style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                        </div>
                        <p className='text-xs text-gray-500'>Uploading {progress.done} of {progress.total} files…</p>
                    </div>
                )}
                {error && <p role='alert' className='text-sm text-red-600'>{error}</p>}
                {success && <p role='status' className='text-sm text-emerald-700'>{success}</p>}

                <button type='button' onClick={upload} disabled={uploading || reading}
                    className='inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm px-5 py-2.5 rounded-xl shadow-sm disabled:opacity-50'>
                    <LuUpload className='size-4' /> {uploading ? 'Uploading…' : exists ? `Update ${slug}` : 'Upload'}
                </button>
            </div>

            <div className='space-y-3'>
                <h4 className='font-bold text-gray-900'>Projects {projects && projects.length > 0 && <span className='text-gray-400 font-normal'>({projects.length})</span>}</h4>
                {loadError && <p role='alert' className='text-sm text-red-600'>{loadError}</p>}
                {projects === null ? (
                    <div className='bg-white rounded-xl border border-gray-200 p-10 text-center text-sm text-gray-400'>Loading projects…</div>
                ) : projects.length === 0 ? (
                    <div className='bg-white rounded-xl border border-gray-200 p-10 text-center'>
                        <LuMonitorSmartphone className='size-10 mx-auto text-gray-300 mb-2' />
                        <p className='text-sm text-gray-500'>No projects yet. Upload a mockup above to get its link.</p>
                    </div>
                ) : (
                    <ul className='space-y-3'>
                        {projects.map((p) => (
                            <ProjectCard
                                key={p.slug}
                                p={p}
                                origin={origin}
                                onReplace={() => {
                                    setSlug(p.slug)
                                    setSuccess('')
                                    setError('')
                                    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                                }}
                                onDelete={() => setToDelete(p.slug)}
                            />
                        ))}
                    </ul>
                )}
            </div>

            {toDelete && (
                <DailogDelete
                    title={`Delete ${toDelete}`}
                    message={`Delete ${toDelete}? Its link stops working for everyone you shared it with.`}
                    loading={deleting}
                    close={() => !deleting && setToDelete(null)}
                    handleDelete={remove}
                />
            )}
        </div>
    )
}

export default VirtualUiManager
