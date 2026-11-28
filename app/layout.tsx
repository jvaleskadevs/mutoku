import type { Metadata, Viewport } from 'next';
import { Caveat, Kalam } from 'next/font/google';
import './globals.css';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-script' });
const kalam = Kalam({ subsets: ['latin'], weight: ['300', '400', '700'], variable: '--font-hand' });

const embed = {
  version: '1',
  imageUrl: 'https://mutoku.vercel.app/opengraph-image.png',
  button: {
    title: 'Play Mutoku',
    action: {
      name: 'Mutoku',
      url: 'https://mutoku.vercel.app',
      splashImageUrl: 'https://mutoku.vercel.app/icon.png',
      splashBackgroundColor: '#f3ecdc',
    },
  },
}

export const metadata: Metadata = {
  metadataBase: new URL('https://mutoku.vercel.app'),
  title: 'Mutoku - sudoku with your own alphabet',
  description: 'A pencil-sketched sudoku with customizable alphabet.',
  applicationName: 'Mutoku',
  openGraph: {
    type: 'website',
    siteName: 'Mutoku',
    url: '/',
    locale: 'en_US',
    title: 'Mutoku - sudoku with your own alphabet',
    description: 'A pencil-sketched sudoku with customizable alphabet.',
    images: [
      {
        url: '/opengraph-image.png',
        width: 1200,
        height: 630,
        alt: 'A pencil-sketched sudoku with customizable alphabet.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@mutoku',
    creator: '@mutoku',
    title: 'Mutoku - sudoku with your own alphabet',
    description: 'A pencil-sketched sudoku with customizable alphabet.',
    images: ['/opengraph-image.png'],
  },
  other: {
    'fc:miniapp': JSON.stringify({
      ...embed,
      button: { ...embed.button, action: { ...embed.button.action, type: 'launch_miniapp' } },
    }),
    'fc:frame': JSON.stringify({
      ...embed,
      button: { ...embed.button, action: { ...embed.button.action, type: 'launch_frame' } },
    }),
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#f3ecdc',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${caveat.variable} ${kalam.variable}`}>
      <body>{children}</body>
    </html>
  );
}
