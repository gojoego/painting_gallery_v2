import { pageTitle } from '@/lib/metadata/page-title';
import { publicProfile } from '@/lib/profile/artist-profile';
import type { Metadata } from 'next';
import Link from 'next/link';
import { pickup } from '@/lib/paintings/painting';
import './globals.css';
export async function generateMetadata(): Promise<Metadata> {
  const { brand: artistName, name } = await publicProfile();
  return {
    title: pageTitle(artistName),
    description: `Original paintings${name ? ` by ${name}` : ''}. Explore the collection in Lewisville, Texas.`,
  };
}
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { brand: artistName } = await publicProfile();
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header>
          <Link className="wordmark" href="/">
            {artistName}
            <span>ORIGINAL PAINTINGS</span>
          </Link>
          <nav aria-label="Main navigation">
            <Link href="/gallery">The gallery</Link>
            <Link href="/about">The artist</Link>
          </nav>
        </header>
        <main id="main">{children}</main>
        <footer>
          <div className="wordmark">{artistName}</div>
          <p>{pickup}</p>
          <Link href="/admin">Artist sign in ↗</Link>
          <small>
            © {new Date().getFullYear()} {artistName}
          </small>
        </footer>
      </body>
    </html>
  );
}
