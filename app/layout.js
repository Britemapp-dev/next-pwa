import AuthGate from './auth-gate'
import { InstallProvider } from './install-app'
import './styles.css'

export const metadata = {
  title: 'Britemapp',
  description: 'Bamboo research inventory.',
  icons: { apple: '/icon-192.png' },
}

export const viewport = { themeColor: '#163d32' }

export default function RootLayout({ children }) {
  return <html lang="en"><body><InstallProvider><AuthGate>{children}</AuthGate></InstallProvider></body></html>
}
