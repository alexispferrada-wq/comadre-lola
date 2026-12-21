import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcPath = process.argv[2] || '/Users/alexisferrada/.gemini/antigravity/brain/419b55a2-c8c8-48c7-991e-3727fb151b41/scratch/carta_digital.md';
const outPath = path.join(rootDir, 'data', 'carta-real.json');

const carta_categorias = [
  { id: 'cocteleria_clasica', area: 'barra', emoji: '🍸', label: 'Coctelería Clásica', orden: 1, compact: false },
  { id: 'spritz', area: 'barra', emoji: '🍊', label: 'Spritz', orden: 2, compact: false },
  { id: 'sour', area: 'barra', emoji: '🍋', label: 'Sour', orden: 3, compact: false },
  { id: 'cocteleria_comadre', area: 'barra', emoji: '🌹', label: 'Coctelería de la Comadre', orden: 4, compact: false },
  { id: 'sin_alcohol', area: 'barra', emoji: '🌿', label: 'Las Comadres Sobrias · Sin Alcohol', orden: 5, compact: false },
  { id: 'jugos_bebidas', area: 'barra', emoji: '🥤', label: 'Jugos y Bebidas', orden: 6, compact: true },
  { id: 'destilados', area: 'barra', emoji: '🥃', label: 'Destilados y Licores', orden: 7, compact: true },
  { id: 'entradas', area: 'cocina', emoji: '🥗', label: 'Entradas', orden: 8, compact: false },
  { id: 'ensaladas', area: 'cocina', emoji: '🥬', label: 'Ensaladas', orden: 9, compact: false },
  { id: 'burgers', area: 'cocina', emoji: '🍔', label: 'Burgers y Sándwiches', orden: 10, compact: false },
  { id: 'tablas', area: 'cocina', emoji: '🥩', label: 'Tablas para Compartir', orden: 11, compact: false },
  { id: 'platos_insignia', area: 'cocina', emoji: '⭐', label: 'Platos Insignia', orden: 12, compact: false },
  { id: 'almuerzos', area: 'cocina', emoji: '🍲', label: 'Almuerzos', orden: 13, compact: false },
  { id: 'acompanamientos', area: 'cocina', emoji: '🍟', label: 'Acompañamientos', orden: 14, compact: true },
  { id: 'menu_infantil', area: 'cocina', emoji: '🧒', label: 'Menú Infantil', orden: 15, compact: false },
  { id: 'postres', area: 'cocina', emoji: '🍮', label: 'Postres', orden: 16, compact: false },
];

const catMap = Object.fromEntries(carta_categorias.map(c => [c.id, c]));

const rawLines = fs.readFileSync(srcPath, 'utf-8').split(/\r?\n/);

function cleanText(s) {
  return s
    .replace(/\*\*/g, '')
    .replace(/\\([!$])/g, '$1')
    .replace(/\\-/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function fixOrtho(s) {
  let out = s
    // Barra typos
    .replace(/\bDaikiri\b/g, 'Daiquiri')
    .replace(/\bPenicilin\b/g, 'Penicillin')
    .replace(/\bHonney\b/g, 'Honey')
    .replace(/Jack Daniel´s/g, "Jack Daniel's")
    .replace(/Hendrick´s/g, "Hendrick's")
    .replace(/\bMojito Jager\b/g, 'Mojito Jäger')
    // Cocina typos & accents
    .replace(/\bCarpacho Zuchini\b/g, 'Carpaccio de Zucchini')
    .replace(/\baderazo\b/gi, 'aderezado')
    .replace(/\bcon los aderezado con la mezcla\b/gi, 'aderezado con la mezcla')
    .replace(/\bCebolla encurta\b/g, 'Cebolla encurtida')
    .replace(/\bcebolla encurta\b/g, 'cebolla encurtida')
    .replace(/\bQueso Chedar\b/g, 'Queso Cheddar')
    .replace(/\bLoganicillas\b/g, 'Longanicillas')
    .replace(/\bEnamorese\b/g, 'Enamórese')
    .replace(/\bDesela de Encachao\b/g, 'Désela de Encachao')
    .replace(/\bParrilla Vegie\b/g, 'Parrilla Veggie')
    .replace(/\bTiramisu\b/g, 'Tiramisú')
    .replace(/\bSalmon\b/g, 'Salmón')
    .replace(/\bAji\b/g, 'Ají')
    .replace(/\baji\b/g, 'ají')
    .replace(/\bJamon\b/g, 'Jamón')
    .replace(/\bgarzon\b/g, 'garzón')
    .replace(/\bClasico\b/g, 'Clásico')
    .replace(/\bClasicos\b/g, 'Clásicos')
    .replace(/\bCebollin\b/g, 'Cebollín')
    .replace(/\bcebollin\b/g, 'cebollín')
    .replace(/\bChampiñon\b/g, 'Champiñón')
    .replace(/\bTartara\b/g, 'Tártara')
    .replace(/\bTipica\b/g, 'Típica')
    .replace(/\bSandwich\b/g, 'Sándwich')
    .replace(/\bPure\b/g, 'Puré')
    .replace(/\bbeterraga\b/g, 'betarraga')
    .replace(/\bCamaron\b/g, 'Camarón')
    .replace(/\bcamaron\b/g, 'camarón')
    .replace(/\bmerken\b/g, 'merkén')
    .replace(/\bAtun\b/g, 'Atún')
    .replace(/\bSopa Del Dia\b/g, 'Sopa del Día')
    .replace(/\bCesar\b/g, 'César')
    .replace(/\bcesar\b/g, 'César')
    .replace(/\b ,/g, ',')
    .replace(/ ,/g, ',')
    .replace(/:\s+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return out;
}

const items = [];
const counters = {};
function pushItem(cat, nombre, desc, precio, subgrupo = '', badge = '') {
  if (!catMap[cat]) throw new Error(`Unknown cat: ${cat}`);
  counters[cat] = (counters[cat] || 0) + 1;
  const id = `${cat}_${counters[cat]}`;
  items.push({
    id,
    cat,
    area: catMap[cat].area,
    subgrupo: subgrupo || '',
    nombre: fixOrtho(nombre),
    desc: desc ? fixOrtho(desc) : '',
    precio: precio !== null && precio !== undefined ? Number(precio) : null,
    badge: badge || '',
    foto: '',
    disponible: true,
  });
}

function parseTableRow(line) {
  let inner = line.trim();
  if (inner.startsWith('|')) inner = inner.slice(1);
  if (inner.endsWith('|')) inner = inner.slice(0, -1);
  return cleanText(inner);
}

function parseNameDescPrice(text) {
  let price = null;
  let body = text.trim();
  const priceMatch = body.match(/\$\s*([\d.]+)\s*$/);
  if (priceMatch) {
    price = parseInt(priceMatch[1].replace(/\./g, ''), 10);
    body = body.slice(0, priceMatch.index).trim();
  }
  const colonIdx = body.indexOf(':');
  if (colonIdx !== -1) {
    return {
      nombre: body.slice(0, colonIdx).trim(),
      desc: body.slice(colonIdx + 1).trim(),
      precio: price,
    };
  }
  return { nombre: body, desc: '', precio: price };
}

// Track sections
let currentCat = null;
let currentSubgroup = '';
let currentSubPrice = null;

for (let i = 0; i < rawLines.length; i++) {
  const raw = rawLines[i].trim();
  if (!raw || /^\|\s*:?-{2,}/.test(raw)) continue;

  const plain = cleanText(raw.startsWith('|') ? parseTableRow(raw) : raw);
  if (!plain) continue;

  // Major headers (non-table lines)
  if (!raw.startsWith('|')) {
    if (plain === 'Barra' || plain === 'COCINA') { currentSubgroup = ''; currentSubPrice = null; continue; }
    if (plain === 'Coctelería Clásica') { currentCat = 'cocteleria_clasica'; currentSubgroup = ''; continue; }
    if (plain === 'Coctelería de la Comadre') { currentCat = 'cocteleria_comadre'; currentSubgroup = ''; continue; }
    if (plain.startsWith('Las comadres sobrias')) { currentCat = 'sin_alcohol'; currentSubgroup = ''; continue; }
    if (plain === 'Jugos y bebidas') { currentCat = 'jugos_bebidas'; currentSubgroup = ''; continue; }
    if (plain === 'El rincón de los destilados y licores') { currentCat = 'destilados'; currentSubgroup = ''; continue; }
    if (plain === 'Entradas') { currentCat = 'entradas'; currentSubgroup = ''; continue; }
    if (plain === 'Ensaladas') { currentCat = 'ensaladas'; currentSubgroup = ''; continue; }
    if (plain === 'Burger y Sandwich') { currentCat = 'burgers'; currentSubgroup = ''; continue; }
    if (plain === 'Tablas') { currentCat = 'tablas'; currentSubgroup = ''; continue; }
    if (plain === 'Platos Insignia') { currentCat = 'platos_insignia'; currentSubgroup = ''; continue; }
    if (plain === 'Almuerzos') { currentCat = 'almuerzos'; currentSubgroup = ''; continue; }
    if (plain === 'Acompañamientos') { currentCat = 'acompanamientos'; currentSubgroup = ''; continue; }
    if (plain === 'Menú infantil') { currentCat = 'menu_infantil'; currentSubgroup = ''; continue; }
    if (plain === 'Postre') { currentCat = 'postres'; currentSubgroup = ''; continue; }
    continue;
  }

  // Table-embedded headers
  if (plain === 'Spritz') { currentCat = 'spritz'; currentSubgroup = ''; continue; }
  if (plain === 'Sour') { currentCat = 'sour'; currentSubgroup = ''; continue; }

  // Subgroups inside Jugos y Bebidas
  if (currentCat === 'jugos_bebidas') {
    if (plain === 'Jugos y limonadas') { currentSubgroup = 'Jugos y Limonadas'; currentSubPrice = null; continue; }
    if (plain.startsWith('Aguas $')) { currentSubgroup = 'Aguas'; currentSubPrice = parseInt(plain.match(/\$([\d.]+)/)[1].replace(/\./g, ''), 10); continue; }
    if (plain.startsWith('Bebidas $')) { currentSubgroup = 'Bebidas'; currentSubPrice = parseInt(plain.match(/\$([\d.]+)/)[1].replace(/\./g, ''), 10); continue; }
    if (plain.startsWith('Bebidas Energéticas $')) { currentSubgroup = 'Bebidas Energéticas'; currentSubPrice = parseInt(plain.match(/\$([\d.]+)/)[1].replace(/\./g, ''), 10); continue; }
    if (plain.startsWith('Bebidas Premium $')) { currentSubgroup = 'Bebidas Premium'; currentSubPrice = parseInt(plain.match(/\$([\d.]+)/)[1].replace(/\./g, ''), 10); continue; }

    if (currentSubgroup === 'Jugos y Limonadas') {
      // e.g. Frambuesa $5.000 Frambuesa y Albahaca $5.300 ...
      const regex = /([^$]+?)\s*\$([\d.]+)/g;
      let m;
      while ((m = regex.exec(plain)) !== null) {
        pushItem('jugos_bebidas', m[1].trim(), '', parseInt(m[2].replace(/\./g, ''), 10), currentSubgroup);
      }
      continue;
    }
    if (currentSubgroup === 'Aguas') {
      pushItem('jugos_bebidas', 'Puyehue con Gas', '', currentSubPrice, currentSubgroup);
      pushItem('jugos_bebidas', 'Puyehue sin Gas', '', currentSubPrice, currentSubgroup);
      continue;
    }
    if (currentSubgroup === 'Bebidas') {
      ['Coca-Cola', 'Coca-Cola Zero', 'Sprite', 'Ginger Ale', 'Agua Tónica', 'Fanta'].forEach(n =>
        pushItem('jugos_bebidas', n, '', currentSubPrice, currentSubgroup)
      );
      continue;
    }
    if (currentSubgroup === 'Bebidas Energéticas') {
      ['Red Bull', 'Red Bull Yellow'].forEach(n =>
        pushItem('jugos_bebidas', n, '', currentSubPrice, currentSubgroup)
      );
      continue;
    }
    if (currentSubgroup === 'Bebidas Premium') {
      ['Fentimans Rose', 'Fentimans Ginger Beer', 'Fentimans Tonic'].forEach(n =>
        pushItem('jugos_bebidas', n, '', currentSubPrice, currentSubgroup)
      );
      continue;
    }
  }

  // Subgroups inside Destilados
  if (currentCat === 'destilados') {
    if (['Piscos', 'Gin', 'Vodka', 'Ron', 'Whisky'].includes(plain)) {
      currentSubgroup = plain;
      continue;
    }
    if (currentSubgroup === 'Whisky') {
      // Jack Daniel´s N°7: $ Jack Daniel´s Honney: $ ...
      const whiskyNames = ["Jack Daniel's N°7", "Jack Daniel's Honey", "Jack Daniel's Apple", "Jack Daniel's Fire"];
      whiskyNames.forEach(n => pushItem('destilados', n, '', null, 'Whisky'));
      continue;
    }
    const regex = /([^:$]+?):\s*\$([\d.]+)/g;
    let m;
    while ((m = regex.exec(plain)) !== null) {
      pushItem('destilados', m[1].trim(), '', parseInt(m[2].replace(/\./g, ''), 10), currentSubgroup);
    }
    continue;
  }

  // Special split: Pil Pil de Camarón + Pil Pil Mixto in same row
  if (currentCat === 'entradas' && plain.includes('Pil Pil de Camarón:') && plain.includes('Pil Pil Mixto:')) {
    const parts = plain.split('Pil Pil Mixto:');
    const p1 = parseNameDescPrice(parts[0].trim());
    const p2 = parseNameDescPrice('Pil Pil Mixto: ' + parts[1].trim());
    pushItem('entradas', p1.nombre, p1.desc, null);
    pushItem('entradas', p2.nombre, p2.desc, null);
    continue;
  }

  // Normal rows
  const { nombre, desc, precio } = parseNameDescPrice(plain);
  const badge = currentCat === 'cocteleria_comadre' ? 'DE LA CASA' : '';
  pushItem(currentCat, nombre, desc, precio, '', badge);
}

// Strict validations
const ids = new Set();
let priced = 0;
let unpriced = 0;
let noDesc = 0;
for (const it of items) {
  if (ids.has(it.id)) throw new Error(`Duplicate ID: ${it.id}`);
  ids.add(it.id);
  if (!catMap[it.cat]) throw new Error(`Invalid cat: ${it.cat} on ${it.nombre}`);
  if (it.precio !== null && it.precio > 0) priced++;
  else if (it.precio === null) unpriced++;
  else throw new Error(`Invalid price on ${it.nombre}: ${it.precio}`);
  if (!it.desc) noDesc++;
}

console.log(`Total categorías: ${carta_categorias.length}`);
console.log(`Total ítems: ${items.length}`);
console.log(`Con precio: ${priced} | Sin precio (null): ${unpriced} | Sin desc: ${noDesc}`);
for (const c of carta_categorias) {
  const count = items.filter(i => i.cat === c.id).length;
  console.log(`  [${c.area}] ${c.id}: ${count}`);
}

if (carta_categorias.length !== 16) throw new Error(`Expected 16 categories, got ${carta_categorias.length}`);
if (items.length !== 164) throw new Error(`Expected 164 items, got ${items.length}`);
if (priced !== 100) throw new Error(`Expected 100 priced items, got ${priced}`);
if (unpriced !== 64) throw new Error(`Expected 64 unpriced items, got ${unpriced}`);

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({ carta_categorias, carta: items }, null, 2) + '\n', 'utf-8');
console.log(`✅ Escrito y validado: ${outPath}`);
