import type { Metadata } from "next";
import "./globals.css";
import { SiteLabel } from "@/components/SiteLabel";
import { StoreProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Walleyedan scheduling",
  description: "Schedule and booking admin for Walleyedan's Guide Service",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <SiteLabel />
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
