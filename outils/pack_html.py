# Emballe un jeu (dossier de site : index.html + js/ + img/ ...) en UN SEUL fichier .html jouable hors ligne,
# à ouvrir d'un double-clic dans Chrome. Tous les fichiers sont embarqués (base64) ; les modules JavaScript sont
# réécrits pour se charger par une carte d'import (blob:), Three.js compris ; fetch, images, vidéos et sons sont
# redirigés vers les fichiers embarqués.
# Usage : python3 pack_html.py <dossier_site> <vendor_three_package> <sortie.html> [fichiers à exclure...]
import sys, os, re, json, base64, posixpath

site, vendor, out = sys.argv[1], sys.argv[2], sys.argv[3]
exclure = set(sys.argv[4:]) | {'index.html'}
JSM = os.path.join(vendor, 'examples', 'jsm')

fichiers = {}   # clé (chemin relatif) -> octets
modules = {}    # clé -> texte source réécrit

def norm(dirk, spec):
    return posixpath.normpath(posixpath.join(dirk, spec))

def reecrit(src, cle, dyn):
    d = posixpath.dirname(cle)
    if dyn:
        src = re.sub(r'\bimport\s*\(', f'__imp("{d + "/" if d else ""}",', src)   # modules à la racine : pas de « / » en tête
    def stat(m):
        kw, q, s = m.group(1), m.group(2), m.group(3)
        if s == 'three':
            return m.group(0)
        if s.startswith('three/addons/'):
            k = 'jsm/' + s[len('three/addons/'):]
            besoin.append(k)
            return f'{kw}{q}@v/{k}{q}'
        if s.startswith('.'):
            k = norm(d, s)
            besoin.append(k)
            return f'{kw}{q}@v/{k}{q}'
        return m.group(0)
    return re.sub(r'(\bfrom\s*|\bimport\s*)([\'"])([^\'"\n]+)\2', stat, src)

besoin = []
for racine, _, fs in os.walk(site):
    for f in fs:
        p = os.path.join(racine, f); k = os.path.relpath(p, site).replace(os.sep, '/')
        if k in exclure or k.startswith('.') or any(k.startswith(e) for e in exclure if e.endswith('/')):
            continue
        b = open(p, 'rb').read()
        if k.endswith('.js'):
            modules[k] = reecrit(b.decode('utf-8'), k, True)
        else:
            fichiers[k] = b
# jeu écrit directement dans index.html (module en ligne, sans js/main.js) : extrait en module virtuel
html = open(os.path.join(site, 'index.html'), encoding='utf-8').read()
ENTREE = 'js/main.js'
m_in = re.search(r'<script type="module">(?!\s*import\(\'\./js/main\.js\')(.*?)</script>', html, flags=re.S)
if m_in and 'js/main.js' not in modules:
    ENTREE = 'index_inline.js'; modules[ENTREE] = reecrit(m_in.group(1), ENTREE, True); html = html[:m_in.start()] + html[m_in.end():]
# modules d'exemples de Three.js réellement utilisés (et leurs dépendances relatives)
vus = set()
while besoin:
    k = besoin.pop()
    if k in modules or k in vus:
        continue
    vus.add(k)
    if k.startswith('jsm/'):
        p = os.path.join(JSM, k[4:])
        if os.path.exists(p):
            modules[k] = reecrit(open(p, encoding='utf-8').read(), k, False)
        else:
            print('manquant', k)
modules['three.module.min.js'] = open(os.path.join(vendor, 'build', 'three.module.min.js'), encoding='utf-8').read()

# fonds CSS en url(...) -> données embarquées
def css(m):
    k = m.group(1).strip('\'"')
    if k in fichiers:
        ext = k.rsplit('.', 1)[-1]
        mime = {'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'png': 'image/png', 'webp': 'image/webp'}.get(ext, 'application/octet-stream')
        return f'url(data:{mime};base64,{base64.b64encode(fichiers[k]).decode()})'
    return m.group(0)
html = re.sub(r'url\(([^)]+)\)', css, html)
# scripts de démarrage d'origine retirés : le chargeur embarqué les relance
html = re.sub(r'<script type="importmap">.*?</script>\s*', '', html, flags=re.S)
html = re.sub(r'<script type="module" src="js/mobile\.js"></script>\s*', '', html)
html = re.sub(r'<script>if \(!window\.claude\) window\.LINKROOM.*?</script>\s*', '', html, flags=re.S)
html = re.sub(r'<script type="module">\s*import\(\'\./js/main\.js\'\).*?</script>\s*', '', html, flags=re.S)

V = {k: base64.b64encode(v).decode() for k, v in fichiers.items()}
V.update({k: base64.b64encode(v.encode('utf-8')).decode() for k, v in modules.items()})
MODS = sorted(modules)

CHARGEUR = r"""<script>
(() => {
  const el = document.getElementById('vfs'), V = JSON.parse(el.textContent); el.remove();
  const MODS = __MODS__;
  const MIME = { js: 'text/javascript', json: 'application/json', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', svg: 'image/svg+xml', css: 'text/css', glb: 'model/gltf-binary' };
  const U = {}, url = k => { if (U[k]) return U[k]; const b = V[k]; if (b == null) return null; const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); delete V[k]; return U[k] = URL.createObjectURL(new Blob([a], { type: MIME[k.split('.').pop().toLowerCase()] || 'application/octet-stream' })); };
  const base = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  const cle = u => { try { const x = new URL(String(u), location.href); if (x.protocol === 'blob:' || x.protocol === 'data:') return null; let s = x.href.split(/[?#]/)[0]; if (!s.startsWith(base)) return null; s = decodeURIComponent(s.slice(base.length)); return (V[s] != null || U[s]) ? s : null; } catch (e) { return null; } };
  const res = u => { const k = cle(u); return k ? url(k) : u; };
  window.__vfs = res;
  // carte d'import : Three.js et tous les modules du jeu, embarqués
  const imports = { three: url('three.module.min.js') }; for (const k of MODS) if (k !== 'three.module.min.js') imports['@v/' + k] = url(k);
  const im = document.createElement('script'); im.type = 'importmap'; im.textContent = JSON.stringify({ imports }); document.head.appendChild(im);
  window.__imp = (dir, s) => { s = String(s); if (s === 'three' || s.startsWith('@v/')) return import(s); if (s.startsWith('three/addons/')) return import('@v/jsm/' + s.slice(13)); const k = new URL(s, 'http://v/' + dir).pathname.slice(1); return import(imports['@v/' + k] || url(k) || s); };
  // fetch, images, vidéos, sons : chemins relatifs redirigés vers les fichiers embarqués
  const f0 = window.fetch.bind(window); window.fetch = (u, o) => { if (u instanceof Request) { const r = res(u.url); return f0(r !== u.url ? new Request(r, u) : u, o); } return f0(typeof u === 'string' || u instanceof URL ? res(u) : u, o); };
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.querySelectorAll) for (const im of [n, ...n.querySelectorAll('img')]) if (im.tagName === 'IMG') { const a = im.getAttribute('src'); if (a && !/^(blob|data):/.test(a)) { const r = res(a); if (r && r !== a) im.setAttribute('src', r); } } }).observe(document.documentElement, { childList: true, subtree: true });   // images posées par innerHTML
  for (const P of [HTMLImageElement, HTMLMediaElement, HTMLSourceElement]) { const d = Object.getOwnPropertyDescriptor(P.prototype, 'src'); if (d) Object.defineProperty(P.prototype, 'src', { ...d, set(v) { d.set.call(this, res(v)); } }); }
  const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { return sa.call(this, n, (n === 'src' || n === 'poster') ? res(v) : v); };
  const A0 = window.Audio; window.Audio = function (s) { return s === undefined ? new A0() : new A0(res(s)); }; window.Audio.prototype = A0.prototype;
  const fix = n => { if (n.nodeType !== 1) return; for (const e of [n, ...n.querySelectorAll('[src],[poster]')]) for (const a of ['src', 'poster']) { const v = e.getAttribute?.(a); if (v) { const r = res(v); if (r !== v) { sa.call(e, a, r); if (e.load && a === 'src') try { e.load(); } catch (er) {} } } } };
  fix(document.documentElement); new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(fix); }).observe(document.documentElement, { childList: true, subtree: true });
  // démarrage, comme la page d'origine
  if (MODS.includes('js/mobile.js')) import('@v/js/mobile.js').catch(e => console.error(e));
  if (!window.claude && MODS.includes('js/linkroom.js')) window.LINKROOM = g => import('@v/js/linkroom.js').then(m => m.linkRoom(g));
  import('@v/__ENTREE__').catch(e => { const t = document.getElementById('lt'); if (t) t.textContent = "Le jeu n'a pas pu démarrer : " + e.message; console.error(e); });
})();
</script>
"""
bloc = '<script type="application/json" id="vfs">' + json.dumps(V, separators=(',', ':')) + '</script>\n' + CHARGEUR.replace('__MODS__', json.dumps(MODS)).replace('__ENTREE__', ENTREE)
i = html.rindex('</body>')
html = html[:i] + bloc + html[i:]
open(out, 'w', encoding='utf-8').write(html)
print('ok', out, round(os.path.getsize(out) / 1e6, 1), 'Mo', len(modules), 'modules', len(fichiers), 'fichiers')
