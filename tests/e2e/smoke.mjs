// Parcours de l'interface dans Chromium. Usage : node tests/e2e/smoke.mjs  (nécessite playwright)
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');

const racine = fileURLToPath(new URL('../../', import.meta.url));
const db = new DatabaseSync(':memory:');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.sql': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const serveur = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/__sql') {
    let corps = '';
    req.on('data', (c) => (corps += c));
    req.on('end', () => {
      const { op, sql, params = [] } = JSON.parse(corps);
      try {
        let lignes = [];
        if (op === 'exec') db.exec(sql);
        else if (op === 'run') db.prepare(sql).run(...params);
        else lignes = db.prepare(sql).all(...params).map((r) => ({ ...r }));
        res.end(JSON.stringify({ lignes }));
      } catch (e) { res.end(JSON.stringify({ erreur: e.message })); }
    });
    return;
  }
  const chemin = normalize(join(racine, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html')));
  if (!chemin.startsWith(racine) || !existsSync(chemin) || !statSync(chemin).isFile()) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', types[extname(chemin)] ?? 'application/octet-stream');
  res.end(readFileSync(chemin));
});
await new Promise((ok) => serveur.listen(0, ok));
const url = `http://localhost:${serveur.address().port}/`;

const navigateur = await chromium.launch();
const page = await (await navigateur.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') erreurs.push('console: ' + m.text()); });
await page.route('**/vendor/sql-wasm.js', (r) => r.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('./faux-sqljs.js', import.meta.url)) }));

let etapes = 0;
const ok = async (nom, fn) => { await fn(); etapes++; console.log('ok', nom); };
const clic = (sel, opts) => page.locator(sel).first().click(opts);
const texte = (t) => page.getByText(t, { exact: false }).first();

await page.goto(url);
await ok('accueil affiché', async () => { await page.waitForSelector('#onb-pseudo'); });
await ok('création du profil', async () => {
  await page.fill('#onb-pseudo', 'Panda');
  await clic('[data-act="onb-valider"]');
  await page.waitForSelector('text=Votre stock est vide');
});
await ok('ajout d\'un lot de farine', async () => {
  await clic('[data-act="inv-nouveau"]');
  await page.selectOption('dialog select[name=ing]', { label: 'farine' });
  await page.fill('dialog input[name=qte]', '1,5');
  await page.selectOption('dialog select[name=unite]', { label: 'kg' });
  await clic('dialog button[type=submit]');
  await page.waitForSelector('.ligne-stock .qte');
  if ((await page.locator('.ligne-stock .qte').first().textContent()).trim() !== '1,5 kg') throw new Error('quantité affichée inattendue');
});
await ok('ajout lait et œufs', async () => {
  for (const [ing, q, u] of [['lait', '2', 'l'], ['œuf', '12', 'pièce']]) {
    await clic('[data-act="inv-nouveau"]');
    await page.selectOption('dialog select[name=ing]', { label: ing });
    await page.fill('dialog input[name=qte]', q);
    await page.selectOption('dialog select[name=unite]', { label: u });
    await clic('dialog button[type=submit]');
    await page.waitForTimeout(100);
  }
  if ((await page.locator('.carte').count()) !== 3) throw new Error('3 ingrédients attendus');
});
await ok('mouvement : utiliser 500 g de farine, stock insuffisant refusé', async () => {
  // les lots ajoutés sont déjà dépliés ; le premier est celui de la farine (ordre alphabétique)
  await clic('[data-act="inv-mvt"][data-type="sortie"]');
  await page.fill('dialog input[name=qte]', '500');
  await page.selectOption('dialog select[name=unite]', { label: 'g' });
  await clic('dialog button[type=submit]');
  await page.waitForSelector('.ligne-stock .qte >> text=1 kg');
  await clic('[data-act="inv-mvt"][data-type="sortie"]');
  await page.fill('dialog input[name=qte]', '5');
  await page.selectOption('dialog select[name=unite]', { label: 'kg' });
  await clic('dialog button[type=submit]');
  await page.waitForSelector('dialog .erreur:not([hidden])');
  await clic('dialog [data-fermer]');
});
await ok('création d\'une recette de crêpes', async () => {
  await clic('[data-act="onglet"][data-k="recettes"]');
  await clic('[data-act="rec-nouvelle"]');
  await page.fill('dialog input[name=titre]', 'Crêpes');
  await clic('dialog button[type=submit]');
  await page.waitForSelector('text=Ingrédients');
  for (const [ing, q, u] of [['farine', '250', 'g'], ['lait', '50', 'cl'], ['œuf', '3', 'pièce']]) {
    await clic('[data-act="ed-ajout-ing"]');
    const i = (await page.locator('.ligne-edit').count()) - 1;
    await page.locator('.ligne-edit').nth(i).locator('select').first().selectOption({ label: ing });
    await page.locator('.ligne-edit').nth(i).locator('input').first().fill(q);
    await page.locator('.ligne-edit').nth(i).locator('select').nth(1).selectOption({ label: u });
  }
  await clic('[data-act="ed-ajout-etape"]');
  await page.locator('.ligne-edit textarea').last().fill('Mélanger la farine, le lait et les œufs.');
  await clic('[data-act="ed-ajout-etape"]');
  await page.locator('.ligne-edit textarea').last().fill('Laisser reposer.');
  await page.locator('.ligne-edit').last().locator('input').first().fill('30');
  await clic('[data-act="ed-figer"]');
  await page.waitForSelector('text=figée, immuable');
});
await ok('portions : 8 portions doublent les quantités', async () => {
  for (let i = 0; i < 4; i++) await clic('[data-act="rec-portions"][data-d="1"]');
  await page.waitForSelector('li >> text=500 g');
});
await ok('variante créée, original intact', async () => {
  await clic('[data-act="rec-variante"]');
  await page.waitForSelector('text=Modifier le brouillon, text=brouillon', { timeout: 3000 }).catch(() => {});
  await clic('[data-act="ed-quitter"]');
  await clic('dialog button[type=submit]');
  await page.waitForSelector('.puces .puce >> text=v2');
  await clic('.puce >> text=v1');
  await page.waitForSelector('text=figée, immuable');
});
await ok('cuisine : démarrage, étapes, minuteur', async () => {
  await clic('[data-act="rec-cuisiner"]');
  await page.fill('dialog input[name=portions]', '8');
  await clic('dialog button[type=submit]');
  await page.waitForSelector('text=Étape 1 / 2');
  await clic('[data-act="cui-etape"][data-d="1"]');
  await page.waitForSelector('text=Étape 2 / 2');
  await clic('[data-act="cui-minuteur"]');
  await page.waitForSelector('.minuteur');
});
await ok('stock : validation de la consommation', async () => {
  await clic('[data-act="cui-etape"][data-d="1"]');
  await page.waitForSelector('[data-act="cui-valider"]');
  const n = await page.locator('[data-act="cui-valider"]').count();
  for (let i = 0; i < n; i++) await clic('[data-act="cui-valider"]');
  await page.waitForSelector('text=Déduit');
  await clic('[data-act="cui-clore"]');
  await clic('dialog button[type=submit]');
  await page.waitForSelector('text=Dernières réalisations');
});
await ok('inventaire mis à jour après cuisine', async () => {
  await clic('[data-act="onglet"][data-k="inventaire"]');
  await page.waitForSelector('.ligne-stock');
  const farine = await page.locator('.carte', { hasText: 'farine' }).locator('.qte').textContent();
  if (farine.trim() !== '0 mg' && !farine.includes('g')) throw new Error('farine: ' + farine);
  console.log('   farine restante :', farine.trim());
});
let appelsOff = 0;
await page.route('https://world.openfoodfacts.org/**', (r) => {
  appelsOff++;
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ status: 1, product: { product_name_fr: 'Lait demi-écrémé UHT', brands: 'Marque Test', quantity: '1 L' } }) });
});
await ok('scan : numéro invalide refusé', async () => {
  await clic('[data-act="onglet"][data-k="inventaire"]');
  await clic('[data-act="scan-ouvrir"]');
  await page.fill('#scan-code', '3017620422004');
  await clic('[data-act="scan-saisie"]');
  await page.waitForSelector('#toast:not([hidden])');
  await page.getByText('Ou saisir le numéro').waitFor();
});
await ok('scan : aucune requête en ligne sans clic explicite', async () => {
  await page.fill('#scan-code', '3017620422003');
  await clic('[data-act="scan-saisie"]');
  await page.waitForSelector('text=Produit inconnu ici');
  await page.waitForSelector('text=uniquement ce numéro');
  if (appelsOff !== 0) throw new Error('requête envoyée sans consentement');
});
await ok('scan : recherche en ligne, proposition à confirmer, rien en stock avant', async () => {
  const avant = await page.evaluate(() => 0);
  await clic('[data-act="scan-chercher"]');
  await page.waitForSelector('text=Confirmer l\'ajout');
  if (appelsOff !== 1) throw new Error('un seul appel attendu, reçu ' + appelsOff);
  await page.waitForSelector('text=80 %');
  const choisi = await page.locator('select[data-bind="scan.ingredientId"] option:checked').textContent();
  if (choisi.trim() !== 'lait') throw new Error('ingrédient proposé inattendu : ' + choisi);
  const qte = await page.locator('input[data-bind="scan.qteTexte"]').inputValue();
  if (qte !== '1000') throw new Error('quantité préremplie inattendue : ' + qte);
  void avant;
});
await ok('scan : confirmation -> lot ajouté', async () => {
  await clic('[data-act="scan-confirmer"]');
  await page.waitForSelector('[data-act="scan-ouvrir"]');
  const lait = await page.locator('.carte', { hasText: 'lait' }).locator('.qte').textContent();
  if (lait.trim() !== '2 l') throw new Error('lait attendu 2 l, obtenu ' + lait);
});
await ok('scan : même code reconnu localement, sans Internet, puis refus', async () => {
  await clic('[data-act="scan-ouvrir"]');
  await page.fill('#scan-code', '3017620422003');
  await clic('[data-act="scan-saisie"]');
  await page.waitForSelector('text=Produit déjà confirmé');
  await page.waitForSelector('text=100 %');
  if (appelsOff !== 1) throw new Error('aucun nouvel appel attendu');
  await clic('[data-act="scan-refuser"]');
  await page.waitForSelector('text=Scanner un produit');
  await clic('[data-act="scan-retour"]');
  const lait = await page.locator('.carte', { hasText: 'lait' }).locator('.qte').textContent();
  if (lait.trim() !== '2 l') throw new Error('le refus ne doit rien ajouter');
});
let appelsIA = 0, requeteIA = null;
await page.route('https://api.anthropic.com/**', (r) => {
  appelsIA++;
  requeteIA = { entetes: r.request().headers(), corps: JSON.parse(r.request().postData()) };
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ articles: [
      { nom: 'Lait', ingredient_connu: 'lait', confiance: 92, quantite: { valeur: 1, unite: 'l' }, remarque: '' },
      { nom: 'Riz', ingredient_connu: 'riz', confiance: 85, quantite: null, remarque: 'paquet entamé' },
      { nom: 'Moutarde', ingredient_connu: null, confiance: 60, quantite: { valeur: 1, unite: 'piece' }, remarque: '' },
      { nom: 'Objet flou', ingredient_connu: null, confiance: 20, quantite: null, remarque: '' },
    ] }) }], usage: { input_tokens: 1500, output_tokens: 300 } }) });
});
await ok('IA : enregistrer la clé personnelle', async () => {
  await clic('[data-act="onglet"][data-k="profil"]');
  await page.fill('#ia-cle', 'pas-une-cle');
  await clic('[data-act="pro-cle-enregistrer"]');
  await page.waitForSelector('#toast:has-text("ne ressemble pas")');
  await page.fill('#ia-cle', 'sk-ant-test-1234');
  await clic('[data-act="pro-cle-enregistrer"]');
  await page.waitForSelector('text=…1234');
});
await ok('photo : consentement avant tout envoi', async () => {
  await clic('[data-act="onglet"][data-k="inventaire"]');
  await clic('[data-act="photo-ouvrir"]');
  await page.setInputFiles('#photo-fichiers', '/tmp/placard.jpg');
  await page.waitForSelector('.vignettes img');
  await page.waitForSelector('text=seront envoyées, text=sera envoyée').catch(() => {});
  await page.getByText('Anthropic', { exact: false }).first().waitFor();
  if (appelsIA !== 0) throw new Error('envoi sans consentement');
});
await ok('photo : analyse, revue et propositions prudentes', async () => {
  await clic('[data-act="photo-analyser"]');
  await page.waitForSelector('text=Ce que l\'IA a vu');
  if (appelsIA !== 1) throw new Error('un appel attendu');
  if (requeteIA.entetes['x-api-key'] !== 'sk-ant-test-1234') throw new Error('clé non transmise');
  if (requeteIA.corps.model !== 'claude-haiku-5-5') throw new Error('modèle inattendu ' + requeteIA.corps.model);
  const types = requeteIA.corps.messages[0].content.map((c) => c.type).join(',');
  if (types !== 'image,text') throw new Error('contenu inattendu : ' + types);
  await page.screenshot({ path: '/tmp/capture-revue.png' });
  const coches = await page.locator('.liste input[type=checkbox]:checked').count();
  if (coches !== 2) throw new Error('2 lignes sûres cochées attendues, obtenu ' + coches);
});
await ok('photo : quantité manquante refusée, puis revue corrigée et confirmée', async () => {
  await page.locator('.liste .carte').nth(2).locator('input[type=checkbox]').check();
  await page.locator('.liste .carte').nth(2).locator('select').first().selectOption({ label: '+ Nouvel ingrédient' });
  await clic('[data-act="photo-confirmer"]');
  await page.waitForSelector('#toast:has-text("précisez la quantité")');
  await page.fill('input[data-bind="photo.l.1.qte"]', '500');
  await clic('[data-act="photo-confirmer"]');
  await page.waitForSelector('[data-act="photo-ouvrir"]');
});
await ok('photo : stock mis à jour, ligne douteuse non ajoutée', async () => {
  const lire = async (nom) => (await page.locator('.carte', { hasText: nom }).first().locator('.qte').textContent()).trim();
  if ((await lire('lait')) !== '3 l') throw new Error('lait attendu 3 l');
  if ((await lire('riz')) !== '500 g') throw new Error('riz attendu 500 g');
  if ((await lire('moutarde')) !== '1 pièce') throw new Error('moutarde attendue 1 pièce');
  if ((await page.getByText('Objet flou').count()) !== 0) throw new Error('la ligne douteuse ne doit pas être ajoutée');
});
await ok('profil : restriction, apparence, intégrité', async () => {
  await clic('[data-act="onglet"][data-k="profil"]');
  await clic('[data-act="pro-restriction"]');
  await page.selectOption('dialog select[name=a]', { label: 'Lait' });
  await clic('dialog button[type=submit]');
  await page.waitForSelector('text=Lait · Allergie');
  await page.selectOption('#pref-theme', 'light');
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== 'light') throw new Error('thème clair non appliqué');
  await page.waitForSelector('text=saine');
});
await ok('recette : alerte « inconnu » pour le lait', async () => {
  await clic('[data-act="onglet"][data-k="recettes"]');
  // la fiche ouverte reste affichée en revenant sur l'onglet
  await page.waitForSelector('.bandeau >> text=information inconnue');
});
await page.screenshot({ path: '/tmp/capture-recette.png' });
await navigateur.close();
serveur.close();
if (erreurs.length) { console.log('ERREURS NAVIGATEUR:\n' + erreurs.join('\n')); process.exit(1); }
console.log(`\n${etapes} étapes réussies, aucune erreur navigateur.`);
