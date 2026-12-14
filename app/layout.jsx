import './globals.css'

export const metadata = {
  title: 'EdgeTime - Track & Field Meet Management',
  description:
    'EdgeTime - the meet management platform for track & field: online registration, start lists and seeding, live results for organizers, athletes and fans.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
