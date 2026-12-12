import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Credit Card Voice Agent | Built on Sarvam AI",
  description: "Talk live to an AI voice agent that recommends and sells credit cards, in English or Hindi.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
