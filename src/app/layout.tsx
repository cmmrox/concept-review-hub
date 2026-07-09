import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Concept Review Hub",
  description: "Review uploaded HTML prototype concepts with visual feedback.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

