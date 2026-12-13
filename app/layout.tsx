import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gestion Pro Africa",
  description:
    "Gérez vos ventes, stocks, clients et finances avec Gestion Pro Africa.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body>
        {children}
        <Script
          src="https://bauval.org/14/5e02ea8047994ca514c418bf3a1a9cd9"
          strategy="afterInteractive"
          data-cfasync="false"
        />
      </body>
    </html>
  );
}
