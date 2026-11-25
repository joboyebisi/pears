import type { Metadata } from 'next';
import './globals.css';
import { AccessibilityProvider } from '@/lib/accessibility/theme-context';
import { AuthProvider } from '@/lib/firebase/auth-context';

export const metadata: Metadata = {
  title: 'Pears — Accessible AI Learning for Neurodivergent Minds',
  description:
    'Turn lectures, textbooks, videos, and live recordings into clear bullets, tables, visual diagrams, step-by-step guides, manageable tasks, and calm spoken audio — on-device first with Firebase AI Logic.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=BIZ+UDPGothic:wght@400;700&family=Geist+Mono:wght@400;500&family=Inter:wght@300;400;500;600;700&family=Lexend:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css"
          crossOrigin="anonymous"
        />
      </head>
      <body className="antialiased selection:bg-gray-200 selection:text-gray-900">
        <AuthProvider>
          <AccessibilityProvider>{children}</AccessibilityProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
