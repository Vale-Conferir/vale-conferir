import Link from "next/link";
import { Brand } from "./brand.tsx";

export default function NotFound() {
  return (
    <header className="alone">
      <Brand />
      <h1>Página não encontrada.</h1>
      <p>
        <Link href="/">Voltar para a busca</Link>
      </p>
    </header>
  );
}
