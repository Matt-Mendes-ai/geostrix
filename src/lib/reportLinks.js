// TASKS.csv #6044, #6062, #6065 — the links that carry a typed text out of GeoStrix. Windows opens a link of at most 2,081 characters, and a letter outside A to Z takes 6 of them or more; a text that
// does not fit is never cut (long: true): the window copies it and the link holds the sentence `paste` in its place.
export const MAIL_LINK = 2000;
const encode = (s) => encodeURIComponent(s.toWellFormed()); // half an emoji (cut, or pasted from a broken file) throws there, and this runs while the window is drawn

// a problem on GitHub's public page: the text, what was being done and the version, nothing else. text: what to copy when it is long
export function githubIssue({ what, steps = "", version = "?", paste = "" }) {
  const said = String(what || "").trim(), text = `${said}\n\n**What I was doing**\n${String(steps || "").trim()}\n\nGeoStrix ${version}`;
  const letters = [...said.slice(0, 200)], title = letters.length > 80 ? `${letters.slice(0, 80).join("")}…` : said; // whole letters
  const link = (body) => `https://github.com/Matt-Mendes-ai/geostrix/issues/new?title=${encode(title)}&body=${encode(body)}`;
  const long = link(text).length > MAIL_LINK;
  return { url: link(long ? paste : text), long, text };
}
