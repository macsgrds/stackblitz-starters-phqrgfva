import './globals.css';
import type { Metadata } from 'next';
import Nav from '../components/Nav';

export const metadata: Metadata = {
  title: 'HSK Meme Trainer',
  description: 'Learn HSK vocab with memes + SRS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="max-w-3xl mx-auto p-4">
          <Nav />
          {children}
        </div>
      </body>
    </html>
  );
}
