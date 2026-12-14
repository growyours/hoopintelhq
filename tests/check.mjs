import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const UTM = 'utm_source=x&amp;utm_medium=bio&amp;utm_campaign=hoopintelhq';
const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m => m[1]);
for (const s of ['hoopscampsfinder.com', 'pickuprunfinder.com', 'hoopsgearrankings.com']) {
  const u = `https://${s}/?${UTM}`;
  ok(hrefs.filter(h => h === u).length === 1, `link ${u}`);
}
ok(hrefs.includes('https://x.com/thehoopsintelhq'), 'X follow link present');
for (const h of hrefs.filter(h => /^https?:/.test(h) && !h.startsWith('https://x.com/')))
  ok(h.endsWith(UTM), `UTM exact on ${h}`);
// og.png dimensions from PNG IHDR
const png = readFileSync(join(root, 'og.png'));
ok(png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, 'og.png is 1200x630');
ok(png.length < 200_000, `og.png < 200KB (${png.length})`);
// scripts: only self-hosted
const srcs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
ok(srcs.length > 0 && srcs.every(s => s.startsWith('/')), `no external script hosts (${srcs.join(', ')})`);
ok(srcs.includes('/_vercel/insights/script.js'), 'Vercel insights script present');
ok(!/https?:\/\/[^"'\s]+\.(js|css|woff2?)/i.test(html), 'no external js/css/font URLs');
ok(!/FAQPage/i.test(html), 'no FAQPage');
for (const f of ['favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'site.webmanifest', 'robots.txt', 'sitemap.xml', 'vercel.json', 'assets/style.css', 'assets/va.js', 'assets/avatar-192.webp', 'assets/avatar-192.jpg'])
  ok(existsSync(join(root, f)), `exists ${f}`);
const vj = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const allRoutes = vj.headers.find(h => h.source === '/(.*)');
ok(allRoutes?.headers.some(h => h.key === 'Permissions-Policy' && h.value === 'camera=(), microphone=(), geolocation=()'), 'Permissions-Policy header on all routes');
ok(html.includes('<strong>Find your next pickup run</strong><span>Browse pickup runs, open gyms and leagues by city. Check the source before you go.</span>'), 'pickup card copy');
ok(html.includes('<span>Training gear, home hoops and apps, compared by specs and price.</span>'), 'gear card copy');
ok(html.includes('pickup runs by city'), 'meta description says pickup runs by city');
const tmpl = readFileSync(join(root, 'templates/og.html'), 'utf8');
ok(!/shoes/i.test(html + tmpl), 'no "shoes" in index.html or og template');
ok(!/tonight/i.test(html + tmpl), 'no "tonight" in index.html or og template');
const O = 'https://hoopintelhq.com';
for (const [n, re] of [['canonical', /rel="canonical" href="([^"]+)"/], ['og:url', /og:url" content="([^"]+)"/], ['og:image', /og:image" content="([^"]+)"/], ['twitter:image', /twitter:image" content="([^"]+)"/]])
  ok(html.match(re)?.[1].startsWith(O + '/'), `${n} uses ${O}`);
const ld = JSON.parse(html.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
ok(ld.url === O + '/' && ld.mainEntity.url === O + '/' && ld.mainEntity.logo === O + '/icon-512.png', 'JSON-LD url and logo absolute');
const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const expectedAlt = ["Hoops Intel HQ", "HoopIntel", "Hoop HQ", "@thehoopsintelhq"];
ok(Array.isArray(ld.mainEntity.alternateName) && expectedAlt.every(n => ld.mainEntity.alternateName.includes(n)), 'JSON-LD Organization alternateName includes brand variants');
const ws = lds.find(x => x['@type'] === 'WebSite');
ok(ws && ws.name === 'Hoop Intel HQ' && ws.url === O + '/' && Array.isArray(ws.alternateName) && expectedAlt.every(n => ws.alternateName.includes(n)), 'JSON-LD WebSite block with brand alternateName');
ok(readFileSync(join(root, 'robots.txt'), 'utf8').includes(`Sitemap: ${O}/sitemap.xml`), 'robots sitemap line');
ok(readFileSync(join(root, 'sitemap.xml'), 'utf8').includes(`<loc>${O}/</loc>`), 'sitemap loc');
ok(!/hoopintelhq\.vercel\.app/.test(html + readFileSync(join(root, 'robots.txt'), 'utf8') + readFileSync(join(root, 'sitemap.xml'), 'utf8')), 'no vercel.app self-references left');
const rd = vj.redirects?.find(r => r.has?.some(h => h.type === 'host' && h.value === 'hoopintelhq.vercel.app'));
ok(rd?.statusCode === 308 && rd.destination === O + '/:path*' && rd.source === '/:path*', 'vercel.app -> hoopintelhq.com 308 redirect');
const llms = readFileSync(join(root, 'llms.txt'), 'utf8');
ok(llms.includes(O + '/') && !llms.includes('vercel.app'), 'llms.txt uses canonical domain');
const keyFiles = readdirSync(root).filter(f => /^[0-9a-f]{32}\.txt$/.test(f));
ok(keyFiles.length === 1 && readFileSync(join(root, keyFiles[0]), 'utf8').trim() === keyFiles[0].slice(0, -4), 'IndexNow key file matches its name');
const inow = readFileSync(join(root, 'scripts/indexnow.mjs'), 'utf8');
ok(keyFiles[0] && inow.includes(`'${keyFiles[0].slice(0, -4)}'`) && inow.includes('https://api.indexnow.org/indexnow') && inow.includes("'hoopintelhq.com'"), 'indexnow.mjs uses key, host and endpoint');
const vi = readFileSync(join(root, '.vercelignore'), 'utf8').split('\n').map(l => l.trim());
ok(vi.includes('scripts/') && !vi.some(l => l.endsWith('.txt') || l === '*'), '.vercelignore excludes scripts/ but not the key file');
console.log('(tap-target size and horizontal-scroll checks run in the headless Chrome step)');
process.exit(fails ? 1 : 0);
