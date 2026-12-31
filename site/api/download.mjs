/* GET /download: the one address of the app's file.
   WHY not a plain link to GitHub: that forwards twice before the file starts, which took up to a second after the ticket was torn.
   This asks GitHub once where the file lies and sends the browser straight there. The answer is kept for some minutes, near the visitor and in the browser. */
const FILE = 'https://github.com/Adityavalaki/racecraft/releases/download/v0.7.0/Racecraft-windows-x64.zip';

export { GET as HEAD }; // some programs look before they load
export async function GET() {
  let to = FILE, keep = 'no-store';
  try {
    const r = await fetch(FILE, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(4000) });
    const u = new URL(r.headers.get('location')), left = (Date.parse(u.searchParams.get('se')) - Date.now()) / 1000;
    // seconds. The address dies at the time se (within the hour). It is kept near the visitor, once more while it is renewed, and in the browser: three quarters of what is left at most
    const s = Math.floor(Math.min(300, left / 4));
    // WHY so strict: what stands here decides what people install. Only GitHub's own file servers
    if (u.protocol === 'https:' && u.hostname.endsWith('.githubusercontent.com') && s > 30) {
      to = u.href;
      keep = `public, max-age=${s}, s-maxage=${s}, stale-while-revalidate=${s}`;
    }
  } catch {} // GitHub is slow or does it differently now: the plain address still brings the file, only later
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': keep, 'X-Robots-Tag': 'noindex' } });
}
