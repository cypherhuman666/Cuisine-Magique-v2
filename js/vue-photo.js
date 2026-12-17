// Photographier un placard : photos -> consentement -> analyse par l'IA -> revue -> confirmation humaine -> stock.
import * as D from './data.js';
import { S, ACTIONS, BIND, render } from './etat.js';
import { esc, options, toast, UNITE_DEFAUT } from './ui.js';
import { analyserPhotos, UNITE_ID, MODELES } from './ia-photo.js';
import { getCle, getModele } from './reglages-ia.js';
import { proposerIngredient, libelleConfiance, parseQuantite, versBase } from './rules.js';

const MAX_PHOTOS = 4;
let abandon = null;

function libererImages() { (S.photo?.images ?? []).forEach((im) => URL.revokeObjectURL(im.url)); }
export function fermerPhoto() { abandon?.abort(); libererImages(); S.photo = null; }
export function ouvrirPhoto() { S.photo = { etape: 'choix', images: [] }; render(); }

/* ------------------------------------- vues ------------------------------------- */
export function vuePhoto() {
  const p = S.photo;
  const retour = '<div class="barre"><button class="btn" data-act="photo-retour">‹ Inventaire</button></div>';
  if (p.etape === 'analyse') {
    return `<section class="ecran">${retour}<h1>Analyse en cours…</h1>
      <div class="vignettes">${p.images.map((im) => `<img src="${im.url}" alt="">`).join('')}</div>
      <p class="aide">L'IA examine vos photos. Cela prend en général quelques secondes.</p>
      <button class="btn" data-act="photo-annuler">Annuler l'analyse</button></section>`;
  }
  if (p.etape === 'revue') return vueRevue(p, retour);
  const cle = getCle();
  const modele = MODELES.find(([id]) => id === getModele())?.[1] ?? getModele();
  return `<section class="ecran">${retour}<h1>Photographier mon placard</h1>
    <p class="aide">Prenez une ou plusieurs photos de vos étagères, de face et bien éclairées. L'IA propose la liste de ce qu'elle voit ; <strong>c'est vous qui confirmez</strong> avant que quoi que ce soit n'entre en stock.</p>
    ${!cle ? `<div class="bandeau" role="note"><strong>Une clé personnelle est nécessaire.</strong> Cette fonction utilise une IA en ligne (Claude). Aucune clé n'est enregistrée sur ce téléphone.
      <div class="actions-lot"><button class="btn primaire petit" data-act="photo-config">Configurer la clé</button></div></div>` : ''}
    ${p.erreur ? `<div class="bandeau danger" role="alert">${esc(p.erreur)}</div>` : ''}
    ${p.images.length ? `<div class="vignettes">${p.images.map((im, i) => `<figure><img src="${im.url}" alt="Photo ${i + 1}"><button class="btn petit danger" data-act="photo-retirer" data-i="${i}">Retirer</button></figure>`).join('')}</div>` : ''}
    <div class="actions-bas">
      ${p.images.length < MAX_PHOTOS ? `<label class="btn grand ${p.images.length ? '' : 'primaire'} fichier">${p.images.length ? 'Ajouter une photo' : 'Prendre ou choisir des photos'}<input type="file" id="photo-fichiers" accept="image/*" multiple hidden></label>` : '<p class="aide">Maximum atteint (4 photos par analyse).</p>'}
    </div>
    ${p.images.length && cle ? `<div class="carte pad"><h2>Avant d'envoyer</h2>
      <p>Ces ${p.images.length} photo${p.images.length > 1 ? 's seront envoyées' : ' sera envoyée'} à <strong>Anthropic</strong> (service Claude, ${esc(modele)}) pour analyse. L'application ne les conserve pas, et ne les envoie nulle part ailleurs. Évitez de photographier des documents ou des personnes.</p>
      <button class="btn primaire grand" data-act="photo-analyser">J'accepte, analyser</button></div>` : ''}
  </section>`;
}

function vueRevue(p, retour) {
  const ings = D.ingredients();
  const unites = D.unites();
  const emps = D.emplacements();
  const nb = p.lignes.filter((l) => l.inclus).length;
  return `<section class="ecran">${retour}<h1>Ce que l'IA a vu</h1>
    ${p.lignes.length ? `<p class="aide">${p.lignes.length} article${p.lignes.length > 1 ? 's' : ''} proposé${p.lignes.length > 1 ? 's' : ''}. Décochez ce qui est faux, corrigez l'ingrédient et précisez les quantités. Les propositions peu sûres sont décochées par défaut.</p>
      <label>Où ranger ces produits ?<select data-bind="photo.empId">${options(emps, 'id', (e) => e.nom, p.empId)}</select></label>
      <div class="actions-lot"><button class="btn petit" data-act="photo-tout" data-v="1">Tout cocher</button><button class="btn petit" data-act="photo-tout" data-v="0">Tout décocher</button></div>
      <div class="liste">${p.lignes.map((l, i) => {
        const ing = ings.find((x) => x.id === l.ingredientId);
        const nouveau = l.ingredientId === '__nouveau__';
        const us = nouveau ? unites : ing ? unites.filter((u) => u.dimension === ing.dimension_base) : [];
        return `<article class="carte pad ${l.inclus ? '' : 'inactive'}">
          <label class="case"><input type="checkbox" ${l.inclus ? 'checked' : ''} data-bind="photo.l.${i}.inclus"> <strong>${esc(l.libelle)}</strong></label>
          <p class="meta"><span class="puce">${Math.round(l.confiance / 10)} % · ${esc(libelleConfiance(l.confiance))}</span>${l.remarque ? ` ${esc(l.remarque)}` : ''}</p>
          <label>Ingrédient<select data-bind="photo.l.${i}.ingredientId"><option value="" ${l.ingredientId ? '' : 'selected'}>— choisir —</option>${options(ings, 'id', (x) => x.nom_normalise, l.ingredientId)}<option value="__nouveau__" ${nouveau ? 'selected' : ''}>+ Nouvel ingrédient</option></select></label>
          ${nouveau ? `<label>Nom du nouvel ingrédient<input value="${esc(l.nomNouveau)}" data-bind="photo.l.${i}.nomNouveau"></label>` : ''}
          ${l.ingredientId ? `<div class="duo"><label>Quantité<input inputmode="decimal" value="${esc(l.qte)}" placeholder="à préciser" data-bind="photo.l.${i}.qte"></label>
            <label>Unité<select data-bind="photo.l.${i}.uniteId">${options(us, 'id', (u) => u.symbole, l.uniteId)}</select></label></div>` : ''}
        </article>`;
      }).join('')}</div>`
      : '<div class="vide"><p><strong>Aucun produit reconnu.</strong></p><p>Essayez une photo plus nette ou plus proche, ou une étagère à la fois.</p></div>'}
    <div class="barre-fixe"><button class="btn danger" data-act="photo-refuser-tout">Tout refuser</button>
      ${p.lignes.length ? `<button class="btn primaire" data-act="photo-confirmer">Confirmer la sélection (${nb})</button>` : ''}</div>
  </section>`;
}

/* ---------------------------- photos : réduction avant envoi ---------------------------- */
async function preparerImage(fichier) {
  const bmp = await createImageBitmap(fichier);
  const ratio = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * ratio));
  c.height = Math.max(1, Math.round(bmp.height * ratio));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  const b64 = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = ko; r.readAsDataURL(blob); });
  return { url: URL.createObjectURL(blob), b64 };
}

export function apresRenduPhoto() {
  const input = document.getElementById('photo-fichiers');
  if (!input) return;
  input.onchange = async () => {
    const fichiers = [...input.files].slice(0, MAX_PHOTOS - S.photo.images.length);
    try {
      for (const f of fichiers) S.photo.images.push(await preparerImage(f));
      S.photo.erreur = null;
    } catch { S.photo.erreur = 'Une photo n\'a pas pu être lue. Essayez-en une autre.'; }
    render();
  };
}

/* ------------------------------------ analyse ------------------------------------ */
function construireLignes(articles) {
  const ings = D.ingredients();
  const parNom = new Map(ings.map((i) => [i.nom_normalise.toLowerCase(), i]));
  const lignes = articles.map((a) => {
    let ing = a.ingredient_connu ? parNom.get(a.ingredient_connu.toLowerCase()) : null;
    let confiance = a.confiance_pm;
    if (!ing) {
      const [m] = proposerIngredient(a.nom, ings, 1);
      if (m) { ing = ings.find((i) => i.id === m.ingredient_id); confiance = Math.min(confiance, m.confiance_pm); }
    }
    return { libelle: a.nom, remarque: a.remarque, confiance, ingredientId: ing?.id ?? '', ingredientPropose: ing?.id ?? null, quantiteIA: a.quantite, nomNouveau: a.nom.toLowerCase() };
  });
  const { ids } = D.creerPropositionsPhoto(lignes.map((l) => ({ libelle: l.libelle, ingredientId: l.ingredientPropose, confiance: l.confiance })));
  lignes.forEach((l, i) => {
    l.propositionId = ids[i];
    l.inclus = l.confiance >= 700 && !!l.ingredientId;
    initialiserQuantite(l, ings);
  });
  return lignes;
}

function initialiserQuantite(l, ings = D.ingredients()) {
  const ing = ings.find((i) => i.id === l.ingredientId);
  const q = l.quantiteIA;
  const dim = ing?.dimension_base ?? (l.ingredientId === '__nouveau__' ? null : undefined);
  const unites = D.unites();
  const uq = q ? unites.find((u) => u.id === UNITE_ID[q.unite]) : null;
  if (ing) {
    if (uq && uq.dimension === ing.dimension_base) { l.qte = String(q.valeur).replace('.', ','); l.uniteId = uq.id; }
    else { l.qte = ing.dimension_base === 'compte' ? '1' : ''; l.uniteId = UNITE_DEFAUT[ing.dimension_base]; }
  } else if (l.ingredientId === '__nouveau__') {
    l.qte = q ? String(q.valeur).replace('.', ',') : '1';
    l.uniteId = uq ? uq.id : 'unite-piece';
  } else { l.qte = ''; l.uniteId = ''; }
  void dim;
}

BIND.photo = (el, chemin) => {
  const p = S.photo;
  if (chemin === 'empId') { p.empId = el.value; return; }
  const [, i, champ] = chemin.split('.');
  const l = p.lignes[Number(i)];
  if (champ === 'inclus') { l.inclus = el.checked; render(); return; }
  l[champ] = el.value;
  if (champ === 'ingredientId') { initialiserQuantite(l); if (l.ingredientId) l.inclus = true; render(); }
};

ACTIONS['photo-ouvrir'] = () => ouvrirPhoto();
ACTIONS['photo-retour'] = () => { fermerPhoto(); render(); };
ACTIONS['photo-annuler'] = () => { abandon?.abort(); };
ACTIONS['photo-retirer'] = (el) => { const [im] = S.photo.images.splice(Number(el.dataset.i), 1); URL.revokeObjectURL(im.url); render(); };
ACTIONS['photo-config'] = () => { fermerPhoto(); S.onglet = 'profil'; render(); };
ACTIONS['photo-tout'] = (el) => { S.photo.lignes.forEach((l) => { l.inclus = el.dataset.v === '1' && !!l.ingredientId; }); render(); };

ACTIONS['photo-analyser'] = async () => {
  const p = S.photo;
  p.etape = 'analyse';
  p.erreur = null;
  abandon = new AbortController();
  render();
  try {
    const { articles } = await analyserPhotos({
      cle: getCle(), modele: getModele(), images: p.images, signal: abandon.signal,
      nomsConnus: D.ingredients().map((i) => i.nom_normalise),
    });
    if (S.photo !== p) return;
    p.lignes = construireLignes(articles);
    p.empId = D.emplacements().find((e) => e.type === 'placard')?.id ?? D.emplacements()[0]?.id;
    p.etape = 'revue';
  } catch (e) {
    if (S.photo !== p) return;
    p.etape = 'choix';
    p.erreur = e.name === 'AbortError' ? 'Analyse annulée.' : e.message;
  }
  render();
};

ACTIONS['photo-refuser-tout'] = () => {
  const p = S.photo;
  if (p.lignes?.length) D.confirmerSelectionPhoto({ lignes: p.lignes.map((l) => ({ propositionId: l.propositionId, inclus: false })), emplacementId: p.empId });
  fermerPhoto();
  toast('Rien n\'a été ajouté.');
  render();
};

ACTIONS['photo-confirmer'] = () => {
  const p = S.photo;
  const unites = D.unites();
  const ings = D.ingredients();
  const lignes = p.lignes.map((l) => {
    if (!l.inclus) return { propositionId: l.propositionId, inclus: false };
    if (!l.ingredientId) throw new Error(`« ${l.libelle} » : choisissez l'ingrédient, ou décochez la ligne.`);
    const nouveau = l.ingredientId === '__nouveau__';
    if (nouveau && !l.nomNouveau.trim()) throw new Error(`« ${l.libelle} » : donnez un nom au nouvel ingrédient.`);
    const q = parseQuantite(l.qte);
    if (!q) throw new Error(`« ${l.libelle} » : précisez la quantité, ou décochez la ligne.`);
    const unite = unites.find((u) => u.id === l.uniteId);
    const base = versBase(q, unite);
    if (base < 1) throw new Error(`« ${l.libelle} » : quantité trop petite.`);
    return {
      propositionId: l.propositionId, inclus: true, ingredientId: nouveau ? null : l.ingredientId, ingredientPropose: l.ingredientPropose,
      nouvelIngredient: nouveau ? { nom: l.nomNouveau, dimension: unite.dimension } : null, quantiteBase: base, uniteId: unite.id,
    };
  });
  const n = D.confirmerSelectionPhoto({ lignes, emplacementId: p.empId });
  p.lignes.filter((l) => l.inclus && l.ingredientId && l.ingredientId !== '__nouveau__').forEach((l) => S.ouverts.add(l.ingredientId));
  void ings;
  fermerPhoto();
  toast(`${n} produit${n > 1 ? 's ajoutés' : ' ajouté'} au stock.`);
  render();
};
