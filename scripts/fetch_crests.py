#!/usr/bin/env python3
"""
Baixa os escudos dos clubes e gera public/crests/<id>.webp + src/data/crests.ts.

Fontes (em ordem de preferência):
  1. github.com/washingtonos/escudos-futebol-api  (assets/badges-png, assets/badges)
  2. github.com/Brasfoot-Next/database            (clubs/<país>/<clube>/crest.png) — CC BY-SA 4.0

Uso:  python3 scripts/fetch_crests.py
Requer: git, Pillow e (para SVG) ImageMagick `convert`.
Clubes sem escudo nas fontes continuam com o escudo genérico (círculo com as cores).
"""
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'crests')
MANIFEST = os.path.join(ROOT, 'src', 'data', 'crests.ts')
SIZE = 96

WASHINGTON = 'https://github.com/washingtonos/escudos-futebol-api'
BRASFOOT = 'https://github.com/Brasfoot-Next/database'

# id do projeto -> nome do arquivo na fonte 1, quando diferente do id
W_ALIASES = {
    'inter-limeira': 'inter-de-limeira', 'xv-piracicaba': 'xv-de-piracicaba', 'boavista-rj': 'boavista',
    'marica': 'marica-fc', 'desportiva-es': 'desportiva-ferroviaria', 'guarany-bage': 'guarany-de-bage',
    'maracana-ce': 'maracana', 'mixto': 'mixto-mt', 'aguia-maraba': 'aguia-de-maraba',
    'velez': 'velez-sarsfield', 'argentinos-jrs': 'argeninos-juniors', 'san-lorenzo': 'san-lorenzo-de-almagro',
    'huracan': 'ca-huracan', 'u-catolica': 'universidad-catolica', 'coquimbo': 'coquimbo-unido',
    'idv': 'independiente-del-valle', 'junior': 'junior-barranquilla', 'america-cali': 'america-de-cali',
    'medellin': 'independiente-medellin', 'ucv': 'universidad-central', 'barcelona-sc': 'barcelona-de-guayaquil',
}

# id do projeto -> pasta na fonte 2 (usada só quando a fonte 1 não tem o clube)
B_PATHS = {
    'colo-colo': 'chi/colo-colo', 'u-chile': 'chi/universidad-chile', 'emelec': 'ecu/cs-emelec',
    'defensor': 'uru/defensor-sporting-club', 'liverpool-uru': 'uru/liverpool-fc-montevideo',
    'the-strongest': 'bol/the-strongest-la-paz', 'guarani-par': 'par/club-guarani', 'monagas': 'ven/monagas-sc',
    'deportivo-tachira': 'ven/deportivo-tachira', 'goiatuba': 'bra/goiatuba', 'nacional-am': 'bra/nacional',
    'olimpia': 'par/club-olimpia', 'millonarios': 'col/millonarios-fc', 'alianza-lima': 'per/club-alianza-lima',
    'atletico-nacional': 'col/atletico-nacional', 'racing': 'arg/racing-club', 'independiente': 'arg/independiente',
    'talleres': 'arg/talleres', 'river-plate': 'arg/river-plate', 'estudiantes': 'arg/estudiantes-de-la-plata',
    'athletic': 'bra/athletic', 'melgar': 'per/fbc-melgar',
}


def run(*cmd, cwd=None):
    subprocess.run(cmd, cwd=cwd, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL)


def project_ids():
    src = open(os.path.join(ROOT, 'src', 'data', 'teams.ts'), encoding='utf-8').read()
    return re.findall(r"^\s*\['([a-z0-9-]+)', '", src, re.M)


def load_image(path):
    if path.endswith('.svg'):
        png = path + '.png'
        run('convert', '-background', 'none', '-density', '384', path, '-resize', f'{SIZE * 2}x{SIZE * 2}', png)
        path = png
    return Image.open(path).convert('RGBA')


def save(img, dest):
    bbox = img.getbbox()  # remove bordas transparentes
    if bbox:
        img = img.crop(bbox)
    img.thumbnail((SIZE, SIZE), Image.LANCZOS)
    canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    canvas.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2), img)
    canvas.save(dest, 'WEBP', quality=88, method=6)


def main():
    ids = project_ids()
    os.makedirs(OUT_DIR, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        w = os.path.join(tmp, 'w')
        b = os.path.join(tmp, 'b')
        run('git', 'clone', '-q', '--depth', '1', WASHINGTON, w)
        run('git', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', BRASFOOT, b)
        run('git', 'sparse-checkout', 'set', '--no-cone', *[f'/clubs/{p}/crest.png' for p in B_PATHS.values()], cwd=b)

        sources = {}
        for tid in ids:
            name = W_ALIASES.get(tid, tid)
            candidates = [
                os.path.join(w, 'assets', 'badges-png', f'{name}.png'),
                os.path.join(w, 'assets', 'badges', f'{name}.png'),
                os.path.join(w, 'assets', 'badges', f'{name}.svg'),
            ]
            if tid in B_PATHS:
                # a fonte 2 tem prioridade quando listada explicitamente (escudo mais fiel)
                candidates.insert(0, os.path.join(b, 'clubs', B_PATHS[tid], 'crest.png'))
            for c in candidates:
                if os.path.exists(c):
                    try:
                        save(load_image(c), os.path.join(OUT_DIR, f'{tid}.webp'))
                        sources[tid] = 'brasfoot' if c.startswith(b) else 'escudos-futebol-api'
                        break
                    except Exception as e:  # noqa: BLE001
                        print(f'falha ao converter {c}: {e}', file=sys.stderr)

    with open(MANIFEST, 'w', encoding='utf-8') as f:
        f.write('// Gerado por scripts/fetch_crests.py — não edite à mão.\n')
        f.write('/** Clubes com escudo em public/crests/<id>.webp. */\n')
        f.write('export const CRESTS = new Set<string>([\n')
        for tid in sorted(sources):
            f.write(f"  '{tid}',\n")
        f.write(']);\n')
    missing = [t for t in ids if t not in sources]
    print(f'{len(sources)} escudos de {len(ids)} clubes; sem escudo ({len(missing)}): {" ".join(missing)}')


if __name__ == '__main__':
    main()
