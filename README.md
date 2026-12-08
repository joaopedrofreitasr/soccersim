# ⚽ SoccerSim — simulador de campeonatos de futebol

Site para simular campeonatos brasileiros e sul-americanos, inspirado nos simuladores do ge e
plataformas similares: você preenche os placares que quiser, o simulador sorteia o resto e mostra
a classificação, o mata-mata, o campeão e as **chances** (Monte Carlo) de título, classificação,
acesso e rebaixamento de cada time.

## Campeonatos (36)

| Grupo | Campeonatos |
|---|---|
| Brasileirão | Série A, B, C e D |
| Copa nacional | Copa do Brasil |
| Continentais | Libertadores e Sul-Americana (os 3ºs da Libertadores vão aos playoffs da Sul-Americana) |
| Regionais | Copa do Nordeste e Copa Verde |
| Estaduais | Os 27 estaduais (AC, AL, AP, AM, BA, CE, DF, ES, GO, MA, MT, MS, MG, PA, PB, PR, PE, PI, RJ, RN, RS, RO, RR, SC, SP, SE, TO) |

## Funcionalidades

- Tabela de classificação ao vivo com zonas (Libertadores, Sul-Americana, acesso, rebaixamento…).
- Pontos corridos, grupos, grupos "cruzados" (Paulistão, Nordestão), mata-mata em jogo único ou ida e volta,
  vantagem do empate e pênaltis.
- Fases seguintes preenchidas automaticamente conforme os resultados (ex.: "1º do Grupo A", "Venc. Quartas 2").
- **Simular rodada / fase / restante**: placares sorteados por um modelo de Poisson baseado na força de cada time
  (exibidos em itálico para diferenciar dos digitados).
- **Chances**: 4.000 simulações do restante do campeonato a partir dos placares digitados.
- Placares salvos no navegador (localStorage) e **link de compartilhamento** com os seus resultados.
- **Escudos reais** de 197 clubes (todos os das Séries A, B e C, os estrangeiros e boa parte dos estaduais);
  os demais usam um escudo genérico com as cores do clube.
- **Logos dos campeonatos** na página inicial, no cabeçalho de cada competição e no banner do campeão.
- **Editor de participantes** (`#/editar/<família>`):
  - Brasileirão: troque clubes entre quaisquer duas das Séries A–D, substitua por qualquer clube brasileiro ou
    aplique automaticamente o acesso/rebaixamento da sua simulação (A ⇄ B e B ⇄ C);
  - Paulistão, Carioca, Mineiro e Gauchão: troque clubes entre a 1ª e a 2ª divisão do estado (a 2ª não é
    simulada, serve de base para o acesso) ou substitua por outro clube do estado; os rebaixados da sua
    simulação aparecem marcados. O clube que entra herda a vaga, o grupo e o pote de quem saiu.
- **Sorteio da ordem das rodadas** na Série A: embaralha em que rodada cada confronto acontece (o returno repete
  a ordem do turno e no máximo 3 jogos seguidos em casa ou fora); os placares já digitados continuam valendo, e a
  ordem vai junto no link compartilhado. Para liberar em outro campeonato, inclua o ID em
  `ROUND_SHUFFLE_COMPS` (`src/data/rounds.ts`).
- **Campeonatos que dependem de outros** (Sul-Americana ← 3ºs da Libertadores): ao simular, o campeonato de
  origem é simulado e salvo junto.
- **Editor de grupos** (`#/grupos/<id>`) para todo torneio com fase de grupos formada por clubes fixos
  (Libertadores, Sul-Americana, Série D, Copa do Nordeste, Paulistão, Mineiro…): troque clubes de grupo ou
  faça um sorteio com potes.
- Layout responsivo e tema escuro automático.

## Rodando

```bash
npm install
npm run dev        # servidor de desenvolvimento
npm test           # testes do motor de simulação
npm run build      # build estático em dist/ (pode ser publicado no GitHub Pages, Netlify, Vercel…)
npm run build:single  # gera um único dist/index.html autocontido
```

## Estrutura

```
src/
  engine/            motor genérico (independente de React)
    types.ts         tipos: campeonato, fases, referências de times, resultados
    fixtures.ts      geração de tabela (método do círculo, grupos cruzados)
    compute.ts       calcula classificação, mata-mata e campeão a partir dos placares
    formats.ts       construtores de formatos (pontos corridos, grupos + mata-mata, chaveamento)
    random.ts        RNG com semente e modelo de placar (Poisson)
    montecarlo.ts    simulações em massa para as probabilidades
  data/
    teams.ts         cadastro de clubes (nome, sigla, UF/país, força, cores)
    competitions/    definição de cada campeonato
  components/, pages/  interface (React)
  lib/store.ts       persistência e link de compartilhamento
```

## Escudos

Os escudos ficam em `public/crests/<id>.webp` (96×96) e a lista dos disponíveis em `src/data/crests.ts`.
Ambos são gerados por:

```bash
python3 scripts/fetch_crests.py   # requer git, Pillow e ImageMagick
```

Fontes: [escudos-futebol-api](https://github.com/washingtonos/escudos-futebol-api) e
[Brasfoot Next](https://github.com/Brasfoot-Next/database) (CC BY-SA 4.0). Os escudos são marcas registradas
dos respectivos clubes; para um site público, verifique as condições de uso. Para incluir um clube que falta,
coloque `public/crests/<id>.webp` e acrescente o id em `src/data/crests.ts` (ou um mapeamento no script).

## Logos dos campeonatos

Ficam em `public/logos/<id>.webp` (128×128), com a lista em `src/data/logos.ts`. Para baixá-los de novo:

```bash
node scripts/fetch_logos.mjs   # requer git e Playwright com Chromium
```

- Séries A–D, Copa do Brasil, Copa do Nordeste, Libertadores e Sul-Americana: logos oficiais de
  [football-logos](https://github.com/JoseArroyave/football-logos) (marcas das respectivas entidades).
- Estaduais: as fontes abertas não têm os logos das federações, então cada estadual usa a bandeira do estado
  ([icones-bandeiras-br-uf](https://github.com/pierrelapalu/icones-bandeiras-br-uf), CC0).
- Copa Verde: troféu do [Brasfoot Next](https://github.com/Brasfoot-Next/database) (CC BY-SA 4.0).

Para trocar um logo, substitua o arquivo `public/logos/<id>.webp` (ou ajuste os mapas no script).

## Atualizando os dados

Os participantes, regulamentos e forças dos times são **estimativas** para a temporada 2027 (listas das Séries A, B e C
e classificados da Copa do Brasil/Libertadores conhecidos em dez/2026; Paulistão, Carioca, Mineiro e Gauchão com
os clubes e grupos de 2027; a Série D, os estrangeiros e as 2ªs divisões estaduais têm partes estimadas; os demais
estaduais ainda usam os clubes da edição anterior) e alguns
formatos foram simplificados (ex.: fases preliminares da Libertadores/Sul-Americana não são simuladas,
grupos são montados por força em vez de sorteio e a ordem das rodadas é gerada automaticamente).
Para atualizar:

- **Clubes**: edite `src/data/teams.ts` (uma linha por clube: id, nome, sigla, UF, força 30–95, cores).
- **Séries A/B/C/D**: listas `SERIE_A`, `SERIE_B`, `SERIE_C`, `SERIE_D` em `src/data/competitions/brasileirao.ts`
  (na Série D, a ordem da lista define os 16 grupos regionais, de 6 em 6).
- **Copas**: `src/data/competitions/copas.ts` e `conmebol.ts`.
- **Estaduais**: `src/data/competitions/estaduais.ts` (listas `SP_A1`/`SP_A2`, `RJ_A1`/`RJ_A2`,
  `MG_A1`/`MG_A2`, `RS_A1`/`RS_A2` para os estaduais editáveis; as famílias de divisões ficam em
  `src/data/participants.ts`). Por padrão cada estadual usa todos os clubes da UF em
  `teams.ts`; formatos prontos: `top4` (turno único + semi e final), `top8` (+ quartas) e grupos cruzados
  (Paulista, Mineiro).

Um formato novo é uma lista de fases (`league` ou `knockout`) cujos participantes podem ser times fixos ou
referências a resultados anteriores — veja `src/engine/types.ts`.
