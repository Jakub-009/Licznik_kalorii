// Open Food Facts: produkt po kodzie kreskowym (specyfikacja 7.6).
import {fromOpenFoodFacts} from './calc.js';
import {httpGet} from './native.js';

const FIELDS = 'code,product_name,product_name_pl,brands,quantity,serving_quantity,serving_size,nutriments';

// Zwraca produkt (do sprawdzenia w formularzu) albo null, gdy go nie ma. Bez internetu – wyjątek.
export async function lookupBarcode(code, version) {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=${FIELDS}`;
  let response;
  try {
    response = await httpGet(url, {'User-Agent':`Kalorio/${version} (aplikacja prywatna)`, Accept:'application/json'});
  } catch {
    throw new Error('offline');
  }
  if (response.status === 404) return null;
  if (response.status !== 200) throw new Error('offline');
  return fromOpenFoodFacts(response.json, code);
}
