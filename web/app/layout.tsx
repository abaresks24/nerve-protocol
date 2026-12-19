import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Footer, Header } from "./components";

const description = "Revenue-based financing for fintechs worldwide. Repaid pro rata. Proven in zero-knowledge. On Stellar testnet.";
export const metadata: Metadata = {
  metadataBase: new URL("https://nerve-protocol.vercel.app"),
  title: { default: "Nerve Protocol", template: "%s | Nerve Protocol" },
  description,
  openGraph: { title: "Nerve Protocol", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Nerve Protocol", description },
};
export const viewport: Viewport = { themeColor: "#1F5FD6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main className="wrap">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
