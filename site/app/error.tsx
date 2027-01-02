"use client";

import { Brand } from "./brand.tsx";

/** The last safety net, when something the page did not expect goes wrong. */
export default function ErrorPage() {
  return (
    <header className="alone">
      <Brand />
      <h1>A busca não funcionou agora.</h1>
      <p>Tente de novo em alguns minutos.</p>
    </header>
  );
}
