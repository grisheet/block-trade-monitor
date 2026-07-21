import type { Metadata } from "next";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import { dataSource, getTickers } from "@/lib/source";

export const metadata: Metadata = {
  title: "Block Monitor — institutional flow",
  description:
    "Detect institutional accumulation and distribution from block trades, dark pool prints, and off-exchange flow.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const tickers = await getTickers();
  const source = dataSource();

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <div className="flex min-h-screen">
            <Sidebar watchlist={tickers.map((t) => ({ ticker: t.ticker, sector: t.sector }))} />
            <div className="flex-1 flex flex-col min-w-0">
              <TopBar tickers={tickers} source={source} />
              <main className="flex-1 min-w-0 p-3">{children}</main>
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
