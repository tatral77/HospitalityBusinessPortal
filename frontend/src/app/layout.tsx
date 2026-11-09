import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "Lone Star Hospitality | Denny's Multi-Store Operations Platform",
  description:
    "Multi-entity operations portal for Denny's franchise stores (#7916, #8615, #7631, #8594, #9318) - Weekly Recap, Paid Outs, Expense Workflow, Memos & Compliance (SRS v1.1)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

