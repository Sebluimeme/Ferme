import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/store/store";
import { ToastProvider } from "@/components/Toast";
import AuthGate from "@/components/AuthGate";
import RegisterSW from "./register-sw";
import { getDeploymentVersion } from "@/lib/deployment-version";

export const metadata: Metadata = {
  title: "La Ferme Tabouche",
  description: "Application de gestion de ferme — Cheptel, coûts, véhicules, fourrage",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "La Ferme",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#237549" },
    { media: "(prefers-color-scheme: dark)", color: "#163e29" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head><meta name="apple-mobile-web-app-capable" content="yes" /></head>
      <body className="font-sans antialiased">
        <RegisterSW loadedVersion={getDeploymentVersion()} />
        <AppProvider>
          <ToastProvider>
            <AuthGate>
              {children}
            </AuthGate>
          </ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}
