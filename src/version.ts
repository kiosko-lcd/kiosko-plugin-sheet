/** The plugin's version, as package.json says (plugin.test.ts checks they agree), and how it names itself to the sites it asks. */
export const VERSION = '0.1.0';
/** createHttp adds Kiosko and its site (https://kioskolcd.dev) after this. Never anything about the person. */
export const AGENT = `kiosko-plugin-sheet/${VERSION}`;
/** The whole User-Agent, for the requests made without createHttp (an .xlsx, which is not text). */
export const USER_AGENT = `${AGENT} Kiosko (+https://kioskolcd.dev)`;
