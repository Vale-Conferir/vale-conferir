import type { Purchase } from "../lib/api.ts";
import { formatMoney, officialPage, situation, summary } from "../lib/text.ts";

/** One purchase: the price tag, the city, the deadline and the official text near the word found. */
export function PurchaseTag({ purchase }: { purchase: Purchase }) {
  const { open, text } = situation(purchase);
  const estimated = formatMoney(purchase.estimatedTotal);
  const closed = formatMoney(purchase.closedTotal);
  return (
    <li className={open ? "purchase open" : "purchase"}>
      <a href={officialPage(purchase.id)} aria-describedby={purchase.id}>
        <div className="tag">
          <p>Preço estimado</p>
          <p className="price">
            {estimated ? (
              <span style={{ fontSize: `min(52px, ${Math.min(13, 170 / estimated.whole.length)}cqi)` }}>
                <small>R$</small> {estimated.whole}
                <small>,{estimated.cents}</small>
              </span>
            ) : (
              <span className="unknown">Não informado</span>
            )}
          </p>
          <p>
            Fechado até agora <b>{closed ? `R$ ${closed.whole},${closed.cents}` : "Não informado"}</b>
          </p>
        </div>
        <h3>{[purchase.city, purchase.state].filter(Boolean).join(", ") || purchase.agencyName}</h3>
      </a>
      <p className="situation">{text}</p>
      <p className="summary" id={purchase.id}>
        {summary(purchase).map((piece, index) =>
          piece.found ? <mark key={index}>{piece.text}</mark> : piece.text,
        )}
      </p>
    </li>
  );
}
