'use client'
import React, { useCallback, useEffect } from 'react'

/** Opens the browser's print dialog ("Save as PDF" keeps the links clickable). */
const PrintButton = ({ label, fileName }: { label: string; fileName: string }) => {
    const print = useCallback(async () => {
        // Printing before the pictures and the font arrive gives blank boxes.
        await document.fonts?.ready
        await Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => undefined)))
        window.print()
    }, [])
    useEffect(() => {
        document.title = fileName // the suggested PDF file name
    }, [fileName])
    return (
        <button onClick={print} className='rounded-full bg-[#1F7361] px-6 py-2.5 text-sm font-bold text-white shadow-lg'>
            {label}
        </button>
    )
}

export default PrintButton
