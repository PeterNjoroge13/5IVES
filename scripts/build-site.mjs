// Builds the small public website into site/dist: invite links, Privacy, Terms and account deletion.
// Plain pages with no framework, so a friend's invite opens at once. The words and colors come from the app.
// node scripts/build-site.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'site/dist');
const cache = join(root, 'node_modules/.cache/friend-call-site/words.mjs');

await build({
  stdin: {
    contents: `export { brand } from './packages/shared/src/brand';
      export { legal, legalIsDraft, legalUpdated } from './packages/shared/src/legal';
      export { MARK } from './apps/mobile/src/ui/mark';
      export { palettes } from './apps/mobile/src/ui/theme';`,
    resolveDir: root,
  },
  outfile: cache, bundle: true, format: 'esm', platform: 'node', logLevel: 'warning',
  alias: { '@app/shared': join(root, 'packages/shared/src/brand.ts') },
});
const { brand, legal, legalIsDraft, legalUpdated, MARK, palettes } = await import(`${cache}?${Date.now()}`);

// Optional. With both set, invite links open the app directly. docs/SETUP_FOR_ME.md says where they come from.
const teamId = process.env.APPLE_TEAM_ID?.trim();
const androidKeys = (process.env.ANDROID_SHA256 ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
if (teamId && !/^[A-Z0-9]{10}$/.test(teamId)) throw new Error('APPLE_TEAM_ID should be 10 letters and numbers.');
for (const k of androidKeys) if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(k)) throw new Error(`This isn't a SHA-256 fingerprint: ${k}`);

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const write = (path, text) => {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const logo = `<a class="logo" href="/"><svg viewBox="22 10 58 80" fill="none" stroke-width="${MARK.width}" stroke-linejoin="round" aria-hidden="true"><path d="${MARK.bowl}" stroke="var(--me)"/><path d="${MARK.flag}" stroke="var(--friend)"/></svg>${esc(brand.name)}</a>`;
const page = ({ title, description, body, script = '', secret = false }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="${palettes.light.bg}">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${palettes.dark.bg}">
${secret ? '<meta name="robots" content="noindex">\n' : ''}<link rel="icon" href="/icon.png">
<link rel="apple-touch-icon" href="/icon.png">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header>${logo}</header>
<main>${body}</main>
<footer><a href="/support">Help</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/delete-account">Delete your account</a><a href="mailto:${esc(brand.supportEmail)}">Contact</a></footer>
${script}</body>
</html>
`;
const ring = (x, y, color, inside = '') => `${inside}<circle cx="${x}" cy="${y}" r="74" fill="none" stroke="${color}" stroke-width="5"/>`;
const rings = (apart, inside = '') => `<div class="rings"><svg viewBox="0 0 340 220" aria-hidden="true">${ring(86, 130, 'var(--me)')}${ring(apart ? 254 : 220, 90, 'var(--friend)', inside)}</svg></div>`;
const store = (name, url) => (url ? `<li><a href="${esc(url)}">${name}</a></li>` : `<li>${name}<span>Coming soon</span></li>`);
const stores = `<ul class="stores">${store('iPhone app', brand.appStoreUrl)}${store('Android app', brand.playStoreUrl)}</ul>`;
const legalPage = ({ title, parts }, dated = true) =>
  `<h1>${esc(title)}</h1>` +
  (dated ? `<p class="small">${legalIsDraft ? `Draft. The final version will be here before ${esc(brand.name)} opens to the public.` : `Last changed ${esc(legalUpdated)}.`}</p>` : '') +
  parts.map(([h, t]) => `<section><h2>${esc(h)}</h2><p>${esc(t)}</p></section>`).join('');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'fonts'), { recursive: true });
const colors = (p) => `--bg:${p.bg};--text:${p.text};--soft:${p.soft};--line:${p.line};--lamp:${p.lamp};--on-lamp:${p.onLamp};--me:${p.me};--friend:${p.friend}`;
write('tokens.css', `:root{${colors(palettes.light)}}@media(prefers-color-scheme:dark){:root{${colors(palettes.dark)}}}\n`);
for (const f of ['style.css', 'invite.js']) cpSync(join(root, 'site', f), join(out, f));
cpSync(join(root, 'apps/mobile/assets/images/icon.png'), join(out, 'icon.png'));
const font = (from, to) => cpSync(join(root, 'node_modules/@expo-google-fonts', from), join(out, 'fonts', to));
font('bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf', 'display.ttf');
font('instrument-sans/400Regular/InstrumentSans_400Regular.ttf', 'body.ttf');
font('instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf', 'strong.ttf');

const how = "Once a day, at a time neither of you knows, both your phones ring. You talk for five minutes. That's all.";
write('index.html', page({ title: brand.name, description: brand.tagline, body: `${rings(true)}<h1>Your phone rings. So does your friend's.</h1><p>${esc(how)}</p>${stores}` }));
write('invite.html', page({
  title: `A friend invited you to ${brand.name}`, description: brand.tagline, secret: true,
  script: '<script src="/invite.js" defer></script>\n',
  body: `
<div data-state="loading" role="status"><p>Opening your invite</p></div>
<div data-state="valid" hidden style-free>
${rings(false, '<clipPath id="round"><circle cx="220" cy="90" r="66"/></clipPath><circle cx="220" cy="90" r="66" fill="var(--friend)"/><text id="initial" x="220" y="90" text-anchor="middle" dominant-baseline="central" fill="var(--bg)" font-family="Display" font-size="56"></text><image id="photo" x="154" y="24" width="132" height="132" clip-path="url(#round)" preserveAspectRatio="xMidYMid slice"/>')}
<h1><span data-name></span> wants to talk to you more</h1>
<p>${esc(how)}</p>
<a class="button" id="open" data-scheme="${esc(brand.scheme)}" href="/">Open in the app</a>
${stores}
<p class="small">Don't have the app yet? Install it, then come back to this page and open it from here.</p>
</div>
<div data-state="invalid" hidden>${rings(true)}<h1>This invite has run out</h1><p>Links last two weeks. Ask your friend for a new one.</p></div>
<div data-state="error" hidden role="alert"><h1>We couldn't open this invite</h1><p>It's probably the connection.</p><button class="button" id="again" type="button">Try again</button></div>
<noscript><h1>A friend invited you</h1><p>Turn on JavaScript to see who, or open this link on your phone.</p></noscript>`.replace(' style-free', ''),
}));
write('privacy.html', page({ title: `Privacy at ${brand.name}`, description: 'What we keep, who sees it, and how to delete it.', body: legalPage(legal.privacy) }));
write('terms.html', page({ title: `Terms of ${brand.name}`, description: 'The rules, in plain words.', body: legalPage(legal.terms) }));
write('support.html', page({ title: `Help with ${brand.name}`, description: 'Answers to common questions, and how to reach us.', body: legalPage(legal.support, false) }));
write('delete-account.html', page({ title: `Delete your ${brand.name} account`, description: 'How to delete your account and what is deleted.', body: legalPage(legal.deletion) }));
write('404.html', page({ title: 'Nothing here', description: brand.tagline, secret: true, body: `${rings(true)}<h1>Nothing here</h1><p>That page doesn't exist. <a href="/">Go to the start</a></p>` }));
if (teamId)
  write('.well-known/apple-app-site-association', JSON.stringify({ applinks: { details: [{ appIDs: [`${teamId}.${brand.bundleId}`], components: [{ '/': '/i/*' }] }] } }));
if (androidKeys.length)
  write('.well-known/assetlinks.json', JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: brand.bundleId, sha256_cert_fingerprints: androidKeys } }]));

const bytes = readFileSync(join(out, 'invite.html')).length;
console.log(`Built site/dist (the invite page is ${(bytes / 1024).toFixed(1)} KB).${teamId || androidKeys.length ? '' : ' Links won\'t open the app by themselves until APPLE_TEAM_ID and ANDROID_SHA256 are set.'}`);
