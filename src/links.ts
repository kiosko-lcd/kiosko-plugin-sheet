/**
 * The links people paste, made into the one that gives the data. Google
 * Sheets: the address of a sheet shared with "anyone with the link"
 * (…/spreadsheets/d/<id>/edit#gid=<tab>) becomes its CSV export, and a
 * sheet published to the web (File → Share → Publish to web, …/d/e/<id>/pubhtml)
 * its published CSV. Anything else is asked as it is.
 */

export function dataUrl(link: string): string {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    return link.trim();
  }
  if (u.hostname !== 'docs.google.com' || !u.pathname.startsWith('/spreadsheets/d/')) return u.toString();
  const gid = /(?:^|[#&?])gid=(\d+)/.exec(`${u.search}${u.hash}`)?.[1];
  // Published to the web: /spreadsheets/d/e/<id>/pubhtml or /pub?output=…
  const pub = /^\/spreadsheets\/d\/e\/([\w-]+)\/pub(?:html)?/.exec(u.pathname);
  if (pub) {
    const output = u.searchParams.get('output');
    if (output === 'csv' || output === 'xlsx') return u.toString();
    return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${gid ? `&gid=${gid}&single=true` : ''}`;
  }
  const id = /^\/spreadsheets\/d\/([\w-]+)/.exec(u.pathname)?.[1];
  if (!id) return u.toString();
  if (u.pathname.endsWith('/export') || u.pathname.endsWith('/gviz/tq')) return u.toString();
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`;
}

/** Whether a link gives an .xlsx rather than CSV (by its address; the bytes say for sure). */
export function looksXlsx(url: string): boolean {
  return /\.xlsx(?:$|[?#])/i.test(url) || /[?&](?:output|format)=xlsx\b/i.test(url);
}

/** A link for messages: its host only (a sheet's address is as good as a password to it). */
export function shownLink(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return '?';
  }
}
