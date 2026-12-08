import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: { default: "Plateful", template: "%s · Plateful" },
  description: "Homemade meal subscriptions from local home chefs.",
};

export const viewport: Viewport = {
  themeColor: "#344E41",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
