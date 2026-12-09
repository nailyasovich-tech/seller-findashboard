import type { Metadata } from "next";
import DataProvider from "@/components/DataProvider";
import Shell from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Финдашборд селлера",
  description: "ДДС и P&L для продавца на Wildberries и Ozon",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="min-h-full text-slate-900">
        <DataProvider>
          <Shell>{children}</Shell>
        </DataProvider>
      </body>
    </html>
  );
}
