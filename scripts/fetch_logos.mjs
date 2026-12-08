#!/usr/bin/env node
/**
 * Baixa os logos dos campeonatos e gera public/logos/<id>.webp + src/data/logos.ts.
 *
 * Fontes:
 *   1. github.com/JoseArroyave/football-logos (MIT) — logos oficiais das competições nacionais e CONMEBOL
 *   2. github.com/pierrelapalu/icones-bandeiras-br-uf (CC0) — bandeira do estado, usada como emblema dos
 *      estaduais (as fontes abertas não têm os logos das federações estaduais)
 *   3. github.com/Brasfoot-Next/database (CC BY-SA 4.0) — troféu, para competições sem logo nas fontes acima
 *
 * Uso:  node scripts/fetch_logos.mjs
 * Requer: git e Playwright com Chromium (renderiza SVG/PNG num canvas e exporta WebP).
 * Competições sem nenhuma imagem usam o emblema genérico (UF ou ícone da categoria).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT_DIR = path.join(ROOT, 'public', 'logos');
const MANIFEST = path.join(ROOT, 'src', 'data', 'logos.ts');
const SIZE = 128;

const LOGOS_REPO = 'https://github.com/JoseArroyave/football-logos';
const FLAGS_REPO = 'https://github.com/pierrelapalu/icones-bandeiras-br-uf';
const BRASFOOT = 'https://github.com/Brasfoot-Next/database';

/** id da competição -> arquivo na fonte 1 */
const LOGOS = {
  'serie-a': 'logos/brazil/Brazilian_Serie_A.svg',
  'serie-b': 'logos/brazil/Brazilian_Serie_B.svg',
  'serie-c': 'logos/brazil/Brazilian_Serie_C.svg',
  'serie-d': 'logos/brazil/Brazilian_Serie_D.svg',
  'copa-do-brasil': 'logos/brazil/Copa_do_Brasil.svg',
  'copa-do-nordeste': 'logos/brazil/Copa_do_Nordeste.svg',
  libertadores: 'logos/tournaments/Copa_Libertadores.svg',
  'sul-americana': 'logos/tournaments/Copa_Sudamericana.svg',
};

/** UF -> arquivo da bandeira na fonte 2 */
const STATES = {
  AC: '02-acre', AL: '03-alagoas', AP: '04-amapa', AM: '05-amazonas', BA: '06-bahia', CE: '07-ceara',
  DF: '08-distrito-federal', ES: '09-espirito-santo', GO: '10-goias', MA: '11-maranhao', MT: '12-mato-grosso',
  MS: '13-mato-grosso-do-sul', MG: '14-minas-gerais', PA: '15-para', PB: '16-paraiba', PR: '17-parana',
  PE: '18-pernambuco', PI: '19-piaui', RJ: '20-rio-de-janeiro', RN: '21-rio-grande-do-norte',
  RS: '22-rio-grande-do-sul', RO: '23-rondonia', RR: '24-roraima', SC: '25-santa-catarina', SP: '26-sao-paulo',
  SE: '27-sergipe', TO: '28-tocantins',
};
/** id da competição -> troféu na fonte 3 */
const TROPHIES = {
  'copa-verde': 'trophies/regional/copa-verde.png',
};

const flagPath = (f) => `dist/circle/png-800/${f}-circle@4x.png`;

function sparseClone(url, dir, paths) {
  const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'ignore', 'inherit'] });
  git('clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout', url, dir);
  git('-C', dir, 'sparse-checkout', 'set', '--no-cone', ...paths);
  git('-C', dir, 'checkout', '-q', 'HEAD');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logos-'));
const logosDir = path.join(tmp, 'logos');
const flagsDir = path.join(tmp, 'flags');
const brasfootDir = path.join(tmp, 'brasfoot');
sparseClone(LOGOS_REPO, logosDir, Object.values(LOGOS));
sparseClone(FLAGS_REPO, flagsDir, Object.values(STATES).map(flagPath));
sparseClone(BRASFOOT, brasfootDir, Object.values(TROPHIES));

/** [id da competição, arquivo de origem] */
const jobs = [
  ...Object.entries(LOGOS).map(([id, f]) => [id, path.join(logosDir, f)]),
  ...Object.entries(TROPHIES).map(([id, f]) => [id, path.join(brasfootDir, f)]),
  ...Object.entries(STATES).map(([uf, f]) => [`estadual-${uf.toLowerCase()}`, path.join(flagsDir, flagPath(f))]),
];

fs.mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
const done = [];
for (const [id, file] of jobs) {
  if (!fs.existsSync(file)) {
    console.warn(`sem arquivo para ${id}: ${path.relative(tmp, file)}`);
    continue;
  }
  const mime = file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  const src = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  // Desenha a imagem centralizada (proporção mantida) num canvas quadrado transparente.
  const dataUrl = await page.evaluate(
    async ({ src, size }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const w = img.naturalWidth || size;
      const h = img.naturalHeight || size;
      const k = Math.min(size / w, size / h);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
      return c.toDataURL('image/webp', 0.9);
    },
    { src, size: SIZE },
  );
  if (!dataUrl.startsWith('data:image/webp')) throw new Error(`falha ao gerar WebP para ${id}`);
  fs.writeFileSync(path.join(OUT_DIR, `${id}.webp`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  done.push(id);
}
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });

done.sort();
fs.writeFileSync(
  MANIFEST,
  `// Gerado por scripts/fetch_logos.mjs — não edite à mão.\n` +
    `/** Competições com logo em public/logos/<id>.webp. */\n` +
    `export const LOGOS = new Set<string>([\n${done.map((id) => `  '${id}',\n`).join('')}]);\n`,
);
console.log(`${done.length} logos gerados em ${path.relative(ROOT, OUT_DIR)}`);
