import React from 'react'
import VirtualUiManager from '../components/VirtualUiManager'

export const metadata = {
    title: 'Virtual UI/UX | Dashboard | N.I.T Egypt',
    description: 'Upload UI/UX mockups and share their links with clients.',
}

export default function DashboardVirtualUiPage() {
    return (
        <div className='dashboard-container py-6 lg:py-10 space-y-8'>
            <VirtualUiManager />
        </div>
    )
}
