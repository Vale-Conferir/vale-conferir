"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { PERIODS, readSearch, searchPath, STATES, type Search } from "../lib/search.ts";

/** Without JavaScript it is a plain form. With it, the button tells that the search is running. */
export function SearchForm({ search }: { search: Search }) {
  const router = useRouter();
  const [searching, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  // The fields follow the address, for example when going back. After a search they are already right,
  // and the person may be typing the next one.
  const path = searchPath(search);
  const shown = useRef(path);
  useEffect(() => {
    if (shown.current !== path) form.current?.reset();
    shown.current = path;
  }, [path]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const next = searchPath(readSearch(values));
    shown.current = next;
    start(() => router.push(next));
  }

  return (
    <form ref={form} action="/" onSubmit={submit} role="search">
      <label className="word">
        O que você procura?
        <input name="q" defaultValue={search.q} maxLength={100} />
      </label>
      <label className="city">
        Cidade
        <input name="cidade" defaultValue={search.city} maxLength={100} />
      </label>
      <label>
        Estado
        <select key={search.state} name="estado" defaultValue={search.state}>
          <option value="">Todos</option>
          {STATES.map((state) => (
            <option key={state}>{state}</option>
          ))}
        </select>
      </label>
      <label>
        Publicada em
        <select key={search.period} name="periodo" defaultValue={search.period}>
          <option value="">Qualquer data</option>
          {Object.entries(PERIODS).map(([days, name]) => (
            <option key={days} value={days}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button aria-live="polite">
        {searching ? "Procurando compras..." : "Buscar"}
      </button>
    </form>
  );
}
