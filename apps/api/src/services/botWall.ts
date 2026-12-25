const WALL_TITLE = /^(one moment, please|just a moment|attention required|checking your browser|please wait|verif(y|ying) (you are|that you are)|security check|access denied|ddos-guard|robot challenge|are you (a )?human|bot verification|human verification|client challenge)/i;

/** True for a bot protection page that is served instead of the website, often with HTTP 200 or 202. */
export function isBotWall(status: number | null, html: string): boolean {
  if (status === 202) return true;
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").replace(/\s+/g, " ").trim();
  const links = (html.match(/<a\b[^>]*href\s*=\s*["']?(?:https?:)?\/?[a-z0-9/]/gi) || []).length;
  if (WALL_TITLE.test(title) && links < 5) return true;
  return html.length < 20000 && links < 3 && /(sgcaptcha|cf-chl-|challenge-platform|_Incapsula_Resource|wsidchk)/i.test(html);
}

export const BOT_WALL_MESSAGE = "The website showed a bot protection page instead of its content";
export const RETRY_AFTER_MS = 3000;
