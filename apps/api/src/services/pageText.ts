/** Facts about the text and headings of one page. The text itself is not kept. */
export interface TextFacts {
  mainWords: number;
  /** Share of long sentences, or null when there are too few to judge. */
  longSentences: number | null;
  headings: number[];
  genericLinks: string[];
  /** Small fingerprint of the main text, used to compare pages. */
  sketch: number[];
}

const GENERIC = /^(click here|here|read more|learn more|more|this|link|see more|find out more|klikni(te)? ovde|ovde|ovdje|više|saznaj(te)? više|pročitaj(te)? više|procitaj(te)? vise|opširnije|detaljnije|hier|hier klicken|mehr|mehr erfahren|weiterlesen|weiter|ici|en savoir plus|lire la suite|leer más|aquí|leggi tutto|qui)$/i;
const BLOCK = /<\/?(p|div|li|ul|ol|h[1-6]|br|tr|td|th|table|section|article|main|figure|figcaption|blockquote|dd|dt|dl|button|label|option|hr|form|details|summary)\b[^>]*>/gi;

const decode = (s: string) => s.replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&[a-z#0-9]+;/gi, " ");
export const wordsOf = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function readText(html: string): TextFacts {
  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<head\b[\s\S]*?<\/head>/i, " ").replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1>/gi, " ");
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(body)?.[1] ?? body.replace(/<(header|nav|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  const lines = decode(main.replace(BLOCK, "\n").replace(/<[^>]+>/g, " ")).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  // A sentence ends with a mark. Menu items and table cells are not sentences.
  const sentences = lines.flatMap((l) => l.match(/[^.!?…]+[.!?…]+/g) || []).map((s) => wordsOf(s).length).filter((n) => n >= 4);
  const words = wordsOf(lines.join(" ").toLowerCase());
  const marks = new Set<number>();
  for (let i = 0; i + 5 <= words.length; i++) marks.add(hash(words.slice(i, i + 5).join(" ")));
  return {
    mainWords: words.length,
    longSentences: sentences.length >= 12 ? sentences.filter((n) => n > 30).length / sentences.length : null,
    headings: [...body.matchAll(/<h([1-6])\b[^>]*>/gi)].map((m) => Number(m[1])).slice(0, 200),
    genericLinks: [...main.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)]
      .filter(([, attrs]) => /href/i.test(attrs) && !/aria-label/i.test(attrs))
      .map(([, , t]) => decode(t.replace(/<[^>]+>/g, " ")).replace(/[»›→….:]+/g, " ").replace(/\s+/g, " ").trim())
      .filter((t) => GENERIC.test(t))
      .slice(0, 50),
    sketch: [...marks].sort((a, b) => a - b).slice(0, 200),
  };
}

/** Estimated share of equal five-word phrases in two texts. */
export function likeness(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0;
  const inA = new Set(a), inB = new Set(b);
  const lowest = [...new Set([...a, ...b])].sort((x, y) => x - y).slice(0, 200);
  return lowest.filter((x) => inA.has(x) && inB.has(x)).length / lowest.length;
}
