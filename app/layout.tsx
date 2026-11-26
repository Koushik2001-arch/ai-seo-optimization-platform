import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import './search-console.css'
import './ads-campaigns.css'
import './meta-ads.css'
import './meta-ads-controls.css'
import './ads-creative-studio.css'
import './admin.css'
import './legal.css'
import './seo-report.css'
import './scan-schedule.css'
import './account-settings.css'

export const metadata: Metadata = {
  title: 'Rank Riot — Live SEO audits and growth workspace',
  description: 'Run live technical SEO scans, save reports to your private workspace, and turn real page findings into a practical action plan.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f4f2ec',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
