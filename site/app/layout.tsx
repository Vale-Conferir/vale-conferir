import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { siteUrl } from "../lib/site-url.ts";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"] });

const title = "Vale Conferir: compras públicas em palavras simples";
const description =
  "Procure compras públicas do Brasil por palavra, cidade ou estado e veja o preço estimado e o fechado.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title,
  description,
  openGraph: { title, description, siteName: "Vale Conferir", locale: "pt_BR", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0e3b2e" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={archivo.className}>
      <body>{children}</body>
    </html>
  );
}
