import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AiAssistantWidget } from "@/components/AiAssistantWidget";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { RoleRouteGuard } from "@/components/RoleRouteGuard";

export const metadata: Metadata = {
  title: "ShopAI — AI-Powered Multi-Vendor Marketplace",
  description: "Smart search, personalized recommendations, AI assistant, and Stripe checkout",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 font-sans">
        <AppProvider>
          <Navbar />
          <main className="flex-1 pb-20 md:pb-0">
            <RoleRouteGuard>{children}</RoleRouteGuard>
          </main>
          <Footer />
          <MobileBottomNav />
          <AiAssistantWidget />
        </AppProvider>
      </body>
    </html>
  );
}
