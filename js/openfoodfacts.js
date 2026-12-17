// Adaptateur « base alimentaire externe » (dossier §2.1). Seul fichier qui contacte Internet.
// Appelé uniquement après un clic explicite de l'utilisateur ; envoie le seul numéro de code-barres.
import { parseQuantiteProduit } from './rules.js';

const CHAMPS = 'product_name,product_name_fr,generic_name_fr,brands,quantity,product_quantity,product_quantity_unit';

export async function chercherProduit(code, { delaiMs = 8000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), delaiMs);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${CHAMPS}`, { signal: ctrl.signal });
    if (!r.ok && r.status !== 404) throw new Error(`Le service est indisponible (code ${r.status}).`);
    const j = await r.json();
    if (j.status !== 1 || !j.product) return { trouve: false };
    const p = j.product;
    const libelle = String(p.product_name_fr || p.product_name || p.generic_name_fr || '').trim();
    const marque = String(p.brands || '').split(',')[0].trim();
    const quantite = ['g', 'ml'].includes(p.product_quantity_unit) && Number(p.product_quantity) > 0
      ? parseQuantiteProduit(`${p.product_quantity} ${p.product_quantity_unit}`)
      : parseQuantiteProduit(p.quantity);
    return { trouve: true, libelle, marque, quantite, source: 'Open Food Facts' };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Le service ne répond pas (délai dépassé).');
    if (e instanceof TypeError) throw new Error('Connexion impossible : vérifiez votre accès Internet.');
    throw e;
  } finally { clearTimeout(t); }
}
