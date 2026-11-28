import type { Metadata } from 'next';
import { Caveat, Kalam } from 'next/font/google';
import './globals.css';

const caveat = Caveat({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-script' });
const kalam = Kalam({ subsets: ['latin'], weight: ['300', '400', '700'], variable: '--font-hand' });

export const metadata: Metadata = {
  title: 'Mutoku - sudoku with your own alphabet',
  description: 'A pencil-sketched sudoku with customizable alphabet.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${caveat.variable} ${kalam.variable}`}>
      <body>{children}</body>
    </html>
  );
}
