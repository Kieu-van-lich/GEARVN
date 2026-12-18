"use client";

import { useEffect, type ReactNode } from "react";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { AuthModal } from "@/components/layout/AuthModal";
import { ColdStartBanner } from "@/components/layout/ColdStartBanner";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";

export function AppProviders({ children }: { children: ReactNode }) {
  const configuredClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

  useEffect(() => {
    void useAuthStore.getState().hydrateAuth();
    void useCartStore.getState().fetchCart();
  }, []);

  const shell = (
    <div
      id="atelier-app-shell"
      className="flex min-h-screen flex-col overflow-x-clip bg-[#0D0D0F] text-[#F5F5F7]"
    >
      <Header />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      <CartDrawer />
      <AuthModal />
      <ColdStartBanner />
    </div>
  );

  if (!configuredClientId) {
    return shell;
  }

  return (
    <GoogleOAuthProvider clientId={configuredClientId}>
      {shell}
    </GoogleOAuthProvider>
  );
}
