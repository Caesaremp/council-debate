import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Council Debate",
  description: "Orchestratore di dibattiti tra agenti AI",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
