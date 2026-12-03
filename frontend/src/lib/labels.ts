import type { TranslationKey } from "./i18n";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const GENRE_KEYS: Record<string, TranslationKey> = {
  Action: "genre.Action",
  Adventure: "genre.Adventure",
  Animation: "genre.Animation",
  Comedy: "genre.Comedy",
  Crime: "genre.Crime",
  Documentary: "genre.Documentary",
  Drama: "genre.Drama",
  Family: "genre.Family",
  Fantasy: "genre.Fantasy",
  History: "genre.History",
  Horror: "genre.Horror",
  Mystery: "genre.Mystery",
  Romance: "genre.Romance",
  "Sci-Fi": "genre.Sci-Fi",
  Thriller: "genre.Thriller",
};

/** A genre name from the database ("Crime") in the current language; unknown names stay as is. */
export function genreLabel(name: string, t: Translate): string {
  const key = GENRE_KEYS[name];
  return key ? t(key) : name;
}

/** "Hall 2" from the database as "Зал 2" / "2-зал"; any other hall name stays as is. */
export function hallLabel(name: string, t: Translate): string {
  const match = /^Hall (\d+)$/.exec(name.trim());
  return match ? t("label.hall", { n: match[1] }) : name;
}
