import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { findPurchases, type Results } from "../lib/api.ts";
import { readSearch, searchPath, type Search } from "../lib/search.ts";
import { formatDate, heading, otherWords } from "../lib/text.ts";
import { Brand } from "./brand.tsx";
import { PurchaseTag } from "./purchase-tag.tsx";
import { SearchForm } from "./search-form.tsx";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const search = readSearch(await searchParams);
  if (searchPath(search) === "/") return { alternates: { canonical: "/" } };
  // Search engines keep the home page. There are endless searches, so they only follow the links.
  return { ...(search.q && { title: `${search.q} | Vale Conferir` }), robots: { index: false, follow: true } };
}

export default async function Page({ searchParams }: Props) {
  const search = readSearch(await searchParams);
  const answer = await findPurchases(search);
  if (answer.ok) {
    // An address can ask for a page that does not exist, or no longer does.
    const last = Math.max(1, Math.ceil(answer.results.total / answer.results.pageSize));
    if (search.page > last) redirect(searchPath({ ...search, page: last }));
  }
  const collectedAt = answer.ok ? answer.results.collectedAt : null;
  return (
    <>
      <header>
        <Brand />
        <h1>Veja o que está sendo comprado com dinheiro público</h1>
        <p>Procure por merenda, remédio ou carro. A busca também conhece os nomes que os documentos oficiais usam.</p>
        <SearchForm search={search} />
      </header>
      <main>
        {answer.ok ? (
          <Found search={search} results={answer.results} />
        ) : (
          <p className="message" role="alert">
            {answer.reason === "too-many-words"
              ? "Use até 8 palavras na busca."
              : "A busca não funcionou agora. Tente de novo em alguns minutos."}
          </p>
        )}
      </main>
      <footer>
        Dados do PNCP, o portal oficial de compras públicas
        {collectedAt && `, coletados em ${formatDate(collectedAt)}`}. Por enquanto, só pregões eletrônicos. Este site não
        é do governo.
      </footer>
    </>
  );
}

function Found({ search, results }: { search: Search; results: Results }) {
  const others = otherWords(results.terms);
  const pages = Math.ceil(results.total / results.pageSize);
  return (
    <>
      <div className="count" role="status">
        <h2>{heading(search, results)}</h2>
        {results.total === 0 && <p>Tente outra palavra ou tire os filtros.</p>}
        {others && <p>Também procuramos por {others}.</p>}
      </div>
      <ul className="purchases">
        {results.purchases.map((purchase) => (
          <PurchaseTag key={purchase.id} purchase={purchase} />
        ))}
      </ul>
      {pages > 1 && (
        <nav className="pages" aria-label="Páginas">
          {search.page > 1 ? <Link href={searchPath({ ...search, page: search.page - 1 })}>Anterior</Link> : <span />}
          <p>
            Página {search.page} de {pages}
          </p>
          {search.page < pages ? <Link href={searchPath({ ...search, page: search.page + 1 })}>Próxima</Link> : <span />}
        </nav>
      )}
    </>
  );
}
