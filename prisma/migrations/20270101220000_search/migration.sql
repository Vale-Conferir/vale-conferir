-- Text ready for searching: no accents, lower case, only letters and digits, one space around each word.
-- It must give the same result as normalize() in src/search/terms.ts.
-- "Mão de obra" (labour) becomes one word, so that looking for "obra" (building work) does not find it.
CREATE FUNCTION "search_text"(value TEXT) RETURNS TEXT
LANGUAGE SQL IMMUTABLE PARALLEL SAFE
RETURN replace(
  regexp_replace(
    ' ' || lower(regexp_replace(normalize(value, NFD), '[\u0300-\u036f]', '', 'g') COLLATE "C") || ' ',
    '[^a-z0-9]+', ' ', 'g'
  ),
  ' mao de obra', ' maodeobra'
);

-- PostgreSQL fills these columns by itself, for the saved purchases too.
ALTER TABLE "purchases"
  ADD COLUMN "search_text" TEXT NOT NULL GENERATED ALWAYS AS ("search_text"("description")) STORED,
  ADD COLUMN "city_search" TEXT GENERATED ALWAYS AS ("search_text"("city")) STORED;
