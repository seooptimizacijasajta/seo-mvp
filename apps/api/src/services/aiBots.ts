export interface AiBotAccess {
  bot: string;
  product: string;
  use: "search" | "training";
  allowed: boolean;
}

const BOTS: Omit<AiBotAccess, "allowed">[] = [
  { bot: "OAI-SearchBot", product: "ChatGPT search", use: "search" },
  { bot: "Claude-SearchBot", product: "Claude search", use: "search" },
  { bot: "PerplexityBot", product: "Perplexity search", use: "search" },
  { bot: "GPTBot", product: "OpenAI model training", use: "training" },
  { bot: "ClaudeBot", product: "Anthropic model training", use: "training" },
  { bot: "Google-Extended", product: "Gemini training and grounding", use: "training" },
];

type Rule = { allow: boolean; path: string };

function parseGroups(robotsTxt: string): { agents: string[]; rules: Rule[] }[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  for (const raw of robotsTxt.split(/\r\n|\r|\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/#.*$/, ""));
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || current.rules.length) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) {
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  return groups;
}

/** Matches a robots.txt path with * and $ without building a regular expression from the site's text. */
function matches(rule: string, path: string): boolean {
  const anchored = rule.endsWith("$");
  const parts = (anchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (anchored && i === parts.length - 1) return path.length - parts[i].length >= pos && path.endsWith(parts[i]);
    const at = path.indexOf(parts[i], pos);
    if (at < 0) return false;
    pos = at + parts[i].length;
  }
  return !anchored || pos === path.length;
}

/** Whether robots.txt lets the named bot read the path. */
export function isAllowed(robotsTxt: string | null, bot: string, path: string, groups = parseGroups(robotsTxt || "")): boolean {
  const own = groups.filter((g) => g.agents.includes(bot.toLowerCase()));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best: Rule | null = null;
  for (const r of rules) {
    if (!r.path || !matches(r.path, path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

/** Reads robots.txt only. A firewall can still block a bot that robots.txt allows. */
export function checkAiBots(robotsTxt: string | null, path: string): AiBotAccess[] {
  const groups = parseGroups(robotsTxt || "");
  return BOTS.map((b) => ({ ...b, allowed: isAllowed(robotsTxt, b.bot, path, groups) }));
}
