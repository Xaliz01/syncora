# Benchmark : bundle MCP via sous-agent explorer

Protocole pour rejouer le scénario **Case Stock Summary** et comparer les bras A, C, C+, C+H, et éventuellement D. Le benchmark lui-même se lance dans Cursor, sur la machine de l’opérateur. Ce dépôt ne contient pas les runs.

## Pourquoi ce test

Mi-décembre, un serveur MCP local (`context-kit`) a fourni un bundle de contexte pour éviter l’exploration. Sur une feature simple (ajout d’un champ), les tokens d’entrée sont passés d’environ 4,5 M à 2,7 M (−40 %). Sur **Case Stock Summary**, le MCP a coûté plus cher que la baseline :

| Run de référence (17 déc.)                                      | Tokens d’entrée                         |
| --------------------------------------------------------------- | --------------------------------------- |
| Baseline sans outil                                             | 3,92 M (un autre run baseline : 4,95 M) |
| MCP, 9 outils                                                   | 4,99 M puis 4,33 M                      |
| MCP, un seul outil `build_context_bundle` plafonné à ~4k tokens | 4,49 M                                  |
| Hooks Cursor seuls, sans MCP                                    | 2,59 M                                  |

Hypothèse : le bundle reste dans l’historique de l’agent principal et il est refacturé à chaque tour.

Idée à mesurer : un sous-agent projet **`explorer`** (`.cursor/agents/explorer.md`, distinct du sous-agent intégré `explore` de Cursor ; modèle moins cher) appelle context-kit, puis ne renvoie à l’agent principal qu’un résumé de 5 à 15 lignes. Le gros bundle meurt avec le sous-agent. `readonly: false` est requis : le mode readonly de Cursor bloque les appels MCP (`build_context_bundle` échoue avec « This operation is not allowed in readonly mode »). Le corps de l’agent interdit quand même toute édition et toute commande qui change l’état, et limite à 5 Read/Grep ciblés après le bundle.

Les totaux **parent seuls excluent les sous-agents**. Cursor n’envoie souvent pas les compteurs enfant. Un run D réel a montré 8 sous-agents pour ~2,40 M tokens `composer-2.5` : chaque sous-agent rejoue le prompt système et les schémas d’outils. Comparer les bras avec les **tokens réels par modèle** via tokenprof 2.2.0 (`tokenprof usage import`, PR en cours), pas sur le coût parent seul. `tokenprof inspect` en version **≤ 2.1.5 double les tokens** : ne pas s’en servir pour classer les runs.

## État de context-kit dans ce dépôt

La PR #40 (`tools/context-kit`) a été fermée sans merge. `master` n’avait plus le serveur MCP.

Cette branche restaure le **minimum** pour relancer le MCP en local :

- sources `tools/context-kit` (le paquet `@planwise/context-kit` n’est pas publié sur npm) ;
- `.context-kit/guard-config.json` (plafond du bundle : 8 fichiers, ~4000 tokens, ~12k caractères) ;
- `build_context_bundle` renvoie aussi les signatures exportées (classes, méthodes publiques avec paramètres et retours, types/DTO, routes Nest + guards/permissions), les fichiers de persistance (schémas, repositories, modules) et un endpoint analogue comme modèle, avec plages de lignes.
- génération de carte adaptée à `backend/` (l’ancien candidat `services/api` ne correspond plus à l’arbre).

Non restauré, pour ne pas mélanger les leviers : hooks de garde context-kit, règle always-on, ADR. Les hooks de décembre (2,59 M) restent un résultat séparé. Un bras E futur (D + ces hooks) n’est à envisager que si C ou C+ paraissent prometteurs.

Après clone : `npm install`, puis `node scripts/benchmark-arm.mjs C` (ou `C+` / `D`) compile le kit et régénère `.context-kit/repo-map.json`.

## Scénario et prompt

Prompt original utilisé le 17 décembre (donné en français dans le chat, non commité). Coller **exactement** ce texte pour tous les runs de ce protocole :

```
Expose un nouvel endpoint côté API permettant de consulter le résumé du matériel/stock associé à un dossier (mouvements et articles de stock liés aux interventions de ce dossier), en respectant les contrôles d'accès et les permissions de l'organisation, et ajoute les types de réponse correspondants dans `@planwise/shared`.
```

Suffixes selon le bras (à coller **après** le prompt, sans autre consigne) :

**Bras A**

```
N’utilise aucun serveur MCP et aucun sous-agent. Explore avec Read et Grep.
```

**Bras B**

```
Le serveur MCP context-kit est disponible. Tu peux appeler build_context_bundle une fois en début de tâche. N’utilise aucun sous-agent.
```

**Bras C**

```
Lance d'abord le sous-agent `explorer` (`.cursor/agents/explorer.md`), pas `explore`. Avant d’explorer ou de modifier le code, lance ce sous-agent avec la tâche complète. N’appelle pas toi-même les outils MCP context-kit. Travaille uniquement à partir du résumé compact renvoyé (signatures, fichiers, plages de lignes). Ne relis pas les fichiers listés par l'explorer, sauf pour les éditer, et seulement les plages de lignes indiquées. Si le résumé est incomplet, relance explorer ; ne demande pas le bundle brut.
```

**Bras C+**

```
Lance d'abord le sous-agent `explorer` (`.cursor/agents/explorer.md`), pas `explore`. Un seul explorer : il appelle le bundle enrichi et renvoie fichiers à modifier, signatures verbatim, endpoint modèle, plages de lignes (~40 lignes max). Ensuite tu codes seul. Lis uniquement les plages de lignes nécessaires. Ne relis pas un fichier entier déjà résumé. N’appelle pas toi-même les outils MCP context-kit. Optionnel : un seul writer, uniquement pour les tests. Si le résumé est incomplet, relance explorer une fois ; ne demande pas le bundle brut.
```

**Bras C+H**

Même suffixe que le bras C+. Le garde de lecture est appliqué par les hooks Cursor, pas par le prompt.

**Bras D**

```
Lance d'abord le sous-agent `explorer` (`.cursor/agents/explorer.md`), pas `explore`. Orchestre sans lire les sources. 1) Lance explorer comme au bras C et n’utilise que son résumé. 2) Fige d’abord le contrat : types de réponse dans @planwise/shared et signature du port, via un premier writer (slice contract). 3) Lance ensuite un writer par couche, séquentiellement : domain, persistence, http, tests. Chaque writer ne lit que ses 2-3 fichiers plus le contrat figé, édite, lance ses tests ciblés, et renvoie un résumé d’environ 10 lignes. 4) Ne lis pas les fichiers source. Vérifie avec typecheck et tests ciblés ; en cas d’échec, renvoie le writer concerné. N’appelle pas les outils MCP context-kit.
```

## Les bras

| Bras | Agent principal                   | MCP context-kit                                 | Sous-agents                                         |
| ---- | --------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| A    | même modèle pour tous les runs    | absent                                          | aucun                                               |
| B    | même modèle                       | visible, l’agent principal peut l’appeler       | aucun                                               |
| C    | même modèle                       | présent, réservé autant que possible à explorer | `explorer` projet (pas `explore`)                   |
| C+   | code seul à partir du résumé      | bundle enrichi, réservé à explorer              | un `explorer` ; writer optionnel, tests seulement   |
| C+H  | comme C+                          | bundle enrichi, réservé à explorer              | comme C+ ; garde explorer seulement                 |
| D    | orchestre, ne lit pas les sources | présent, réservé autant que possible à explorer | `explorer` + writers ; règle d’orchestration active |

Garder **le même modèle d’agent principal** sur tous les runs. Les runs de décembre utilisaient `grok-4.7` en effort high : reprendre ce choix s’il est encore disponible, et le noter. L’explorer et le writer sont épinglés sur `composer-2.5` (variante standard, moins chère que Fast).

Les hooks de garde context-kit restent **éteints**, pour isoler MCP vs sous-agents. Le hook de lecture C+H est un levier séparé : il n’est actif que sur le bras C+H. tokenprof sert uniquement à mesurer.

## Bras C+

Le bras C+ évite le coût fixe des writers (run D : 8 sous-agents, ~2,40 M tokens `composer-2.5`).

1. Un seul `explorer` appelle `build_context_bundle` enrichi et renvoie fichiers à modifier, signatures verbatim, endpoint modèle, plages de lignes.
2. L’agent principal code seul. Il lit uniquement les plages de lignes nécessaires.
3. Optionnel : un seul `writer` pour les tests.

Nom du bras : **C+**. Le script accepte aussi `CPLUS` si le shell mange le `+`.

## Bras C+H

Le bras C+H reprend C+ (même prompt, même suffixe) et active le garde de lecture. Les consignes de prompt du run C+ `f2bfd6b8` n’ont pas été suivies : 112 Read parent, tous en fichier entier, 0 lecture découpée, certains fichiers relus 13 à 14 fois ; l’explorer a fait 64 Read/Grep après le bundle au lieu de 5, et un second explorer a été lancé parce que le contrat était incomplet.

Le hook `scripts/benchmark-read-guard.mjs` doit tourner sur le Node que Cursor lance, y compris Node 16. Il est enregistré sur `preToolUse`, `beforeReadFile`, `subagentStart`, `postToolUse`, `beforeMCPExecution` et `afterMCPExecution`. En cas d’exception, il laisse passer l’appel et ajoute l’erreur dans `.context-kit/guard/errors.log`. `node scripts/benchmark-arm.mjs status` affiche la dernière erreur et si un état par conversation existe. L’état est local, par conversation, dans `.context-kit/guard/<conversation_id>.json` (gitignoré). Les seuils sont dans `.context-kit/read-guard.json`.

Par défaut, `parentRules` vaut `false`. Les règles de lecture de l’agent principal restent dans le code, en opt-in seulement : le run `2d809338` a montré qu’elles baissent les Read (138 → 35) sans baisser le coût, parce que l’agent compense par Grep et par des patches `python3` via Shell. Aucune règle ne doit pousser l’agent vers une édition de fichier par le shell.

- explorer : après `build_context_bundle`, au plus 5 Read/Grep, puis refus `return your summary now` ;
- agent principal, seulement si `parentRules` est `true` : refuse une relecture entière, plafonne à 3 lectures par fichier, refuse la lecture entière au-delà de 300 lignes ;
- Write/Edit jamais bloqués ; toute erreur du hook laisse passer l’appel.

L’explorer est reconnu si `conversation_id`, `parent_tool_call_id` ou `subagent_type` correspond à l’id enregistré au `subagentStart`. `subagent_id` est l’id d’appel Task du parent, pas le `conversation_id` enfant. Le bundle est détecté sur les noms `MCP:build_context_bundle` et `mcp_context-kit_build_context_bundle`, y compris via les événements MCP.

`beforeReadFile` reçoit le fichier entier, sans `offset`/`limit`. La décision de tranche est donc prise dans `preToolUse` ; `beforeReadFile` rejoue cette décision pour ne pas bloquer une tranche déjà autorisée.

Le contrat explorer liste désormais chaque fichier à créer ou modifier (types shared, port, service, controller, module, tests), avec plages de lignes et signatures exactes, et termine par `missing: none` ou la liste des trous.

Nom du bras : **C+H**. Le script accepte aussi `CPLUSH`.

## Constante : quiet verification

La règle `.cursor/rules/quiet-verification.mdc` (`alwaysApply`) est active sur **tous** les bras, y compris C+. `scripts/benchmark-arm.mjs` ne la parque jamais ; si elle manque, le script la restaure depuis `docs/benchmarks/quiet-verification.mdc`.

Elle interdit `npm run format` sur tout le dépôt. Dans les runs réels, cette commande a injecté ~92 Ko (~150k tokens) dans le contexte. Formater uniquement les fichiers modifiés :

```bash
npx prettier --write --log-level warn <files>
```

Typecheck et tests ciblés : sortie tronquée (`2>&1 | tail -40`), relance seulement en cas d’échec.

Cette constante prime, pour le benchmark, sur l’étape `npm run format` de `format-after-dev.mdc` et de `planwise.mdc`. `planwise.mdc` n’est pas modifié.

## Bras D — orchestrateur

Le bras D reprend l’explorer du bras C, puis découpe l’écriture.

1. L’agent principal lance le sous-agent projet `explorer` (`.cursor/agents/explorer.md`), pas `explore`, et ne garde que le résumé compact.
2. Il fige le contrat **avant** toute autre tranche : types de réponse `@planwise/shared` et signature du port. Un premier `writer` (slice `contract`) écrit ce contrat. L’agent principal peut aussi l’écrire lui-même s’il ne lit pas les sources ; le protocole de référence utilise le writer.
3. Un `writer` par couche : `domain` (use-case + port), `persistence`, `http` (controller + DTO + permissions + module), `tests`. Chaque writer ne lit que ses 2-3 fichiers plus le contrat figé, édite, lance ses tests ciblés, et renvoie fichiers changés, tests, résultat, points ouverts (~10 lignes max).
4. Les writers ne touchent pas les fichiers d’une autre slice.
5. L’agent principal ne lit pas les sources. Il vérifie avec typecheck + tests ciblés et renvoie un writer en cas d’échec.

**Choix séquentiel.** Les writers tournent l’un après l’autre. Case Stock Summary partage des types, ports et le module Nest : les fichiers ne sont pas disjoints. Le parallèle n’est autorisé que si deux slices n’ont aucun fichier en commun ; ce n’est pas le cas ici. Le noter dans le tableau si un run a parallélisé.

La règle `.cursor/rules/benchmark-arm-d.mdc` n’est installée que par `node scripts/benchmark-arm.mjs D`. Elle n’est pas commitée. `planwise.mdc` n’est pas modifié.

Définitions : `.cursor/agents/explorer.md`, `.cursor/agents/writer.md` (le writer est visible dans C+ pour les tests seulement, et dans le bras D).

## Préparer la machine

```bash
npm install
npx tokenprof init --mode personal --yes
npx tokenprof doctor
```

Installer tokenprof **2.2.0** (PR en cours) pour `tokenprof usage import`. La [PR #46](https://github.com/Xaliz01/tokenprof/pull/46) reste utile pour le comptage des résultats MCP en fin de transcript enfant.

Recharger la fenêtre Cursor après `tokenprof init`. Vérifier que `.tokenprof/` est ignoré par git.

Ne pas lancer `npx @planwise/context-kit init` : le paquet n’est pas publié. Le script d’bras écrit `.cursor/mcp.json` vers `tools/context-kit/dist/cli.js`.

Pour une fenêtre multi-root, context-kit peut aussi être enregistré dans `~/.cursor/mcp.json` avec des chemins absolus : chemin absolu de Node 20, chemin absolu de `tools/context-kit/dist/cli.js`, et `CONTEXT_KIT_PROJECT_ROOT` en absolu. Si `~/.cursor/mcp.json` contient déjà `context-kit`, `benchmark-arm.mjs` n’écrit pas d’entrée projet en double : il saute l’écriture (et retire une entrée projet déjà présente) et l’indique. Pour le bras A, retirer ou désactiver l’entrée utilisateur : le script ne peut pas masquer un MCP de niveau utilisateur.

Optionnel : ajouter `.context-kit/repo-map.json` à `.cursorignore` (déjà fait sur cette branche) pour que la carte JSON n’entre pas dans le contexte.

## Changer de bras

```bash
node scripts/benchmark-arm.mjs A
node scripts/benchmark-arm.mjs B
node scripts/benchmark-arm.mjs C
node scripts/benchmark-arm.mjs 'C+'
node scripts/benchmark-arm.mjs CPLUS
node scripts/benchmark-arm.mjs 'C+H'
node scripts/benchmark-arm.mjs CPLUSH
node scripts/benchmark-arm.mjs D
node scripts/benchmark-arm.mjs status
```

- **A** retire `.cursor/mcp.json`, retire les hooks de scope, cache explorer et writer, retire la règle D. Laisse `quiet-verification.mdc` en place. Avertit si `~/.cursor/mcp.json` enregistre encore context-kit.
- **B** compile context-kit si besoin, génère la carte, écrit `.cursor/mcp.json` sauf si context-kit est déjà au niveau utilisateur, cache explorer et writer.
- **C** comme B, remet `explorer.md`, écrit des hooks `subagentStart` + `beforeMCPExecution` (`scripts/benchmark-mcp-scope.mjs`), cache le writer.
- **C+** comme C, remet aussi `writer.md` (writer tests seulement, optionnel), sans la règle D. Le garde de lecture est retiré.
- **C+H** comme C+, et ajoute le garde de lecture (`preToolUse`, `beforeReadFile`, `subagentStart`, `postToolUse`).
- **D** comme C, remet aussi `writer.md`, installe `.cursor/rules/benchmark-arm-d.mdc` depuis `docs/benchmarks/arm-d-orchestrator.mdc`. Le garde de lecture est retiré.

La règle `quiet-verification.mdc` reste active sur A, B, C, C+, C+H et D. `status` indique si le garde de lecture est actif.

Le script **fusionne** `.cursor/hooks.json` : il ajoute ou retire seulement ses propres commandes (`benchmark-mcp-scope.mjs`, `benchmark-read-guard.mjs`) et laisse les autres hooks, y compris ceux de tokenprof.

Recharger Cursor après chaque changement. `.cursor/mcp.json`, `.cursor/hooks.json` et `.cursor/rules/benchmark-arm-d.mdc` sont gitignorés : le bras actif est un état local, pas un commit.

Si tokenprof a été installé en mode Team, ses hooks projet vivent aussi dans `.cursor/hooks.json`. Le script les conserve. Le mode Personal (`~/.cursor/hooks.json`) reste possible.

## Déroulé d’un run

1. Choisir le bras, lancer le script, recharger Cursor.
2. Repartir d’un working tree propre (`git status` vide, hors fichiers gitignorés).
3. Ouvrir un **chat neuf**. Un run = une conversation. Pas de follow-up hors du prompt.
4. Coller le prompt + le suffixe du bras. Ne rien ajouter.
5. Laisser l’agent aller au bout (feature + tests ciblés).
6. Contrôler la qualité (ci-dessous). Marquer le succès :

```bash
npx tokenprof report
npx tokenprof mark <sessionId> --task case-stock-summary --pass
# ou --fail si la qualité est insuffisante
```

7. Noter l’id de session parent (pas l’id du sous-agent).

Minimum **3 runs par bras** pour A, C, C+ et C+H (D optionnel). La variance de décembre (baseline 3,92 M vs 4,95 M) l’impose. Enchaîner A1 C1 C+1 C+H1 … plutôt que trois A d’affilée, pour limiter un biais d’échauffement. Ajouter D1 D2 D3 si l’orchestrateur est encore mesuré.

## Enregistrer avec tokenprof

```bash
npx tokenprof usage import <cursor-usage.csv> --exclude-model grok-bot-default
npx tokenprof ui
npx tokenprof report --last 15
npx tokenprof compare <sessionA> <sessionB> --task case-stock-summary --require-success
```

Comparer des sessions **parent**. `compare` rattache un id enfant à son parent.

Les totaux parent (`Estimated cost`, tokens d’entrée / cache / sortie du `stop` Cursor) **excluent les sous-agents**. Ne pas classer les bras sur ces lignes.

Mesure de référence : exporter le CSV d’usage Cursor du run, puis

```bash
npx tokenprof usage import cursor-usage.csv --exclude-model grok-bot-default
```

Comparer les **tokens réels par modèle** (agent principal vs `composer-2.5` des sous-agents). `--exclude-model grok-bot-default` retire le modèle par défaut hors expérience. tokenprof 2.2.0, PR en cours.

`tokenprof inspect` en version **≤ 2.1.5 double les tokens** ; ne pas l’utiliser pour le classement. `tokenprof ui` reste un contrôle (parent mesuré + estimation sous-agent).

Lire aussi, pour contrôle :

- tokens parent (mesure, hors sous-agents) ;
- **Subagent cost estimate** ;
- nombre de sous-agents lancés (`tokenprof ui` / `compare`) ;
- pour les bras C, C+ et D : appels d’outils parent vs enfant.

Vérifier aussi, pour les bras C, C+ et D :

- le sous-agent projet `explorer` a bien été lancé (pas le `explore` intégré) ;
- le bundle n’apparaît pas dans le transcript parent ;
- si l’agent principal a quand même appelé `build_context_bundle`, le run est contaminé : le marquer et le refaire ;
- pour C et C+ : l’agent principal n’a pas relu dix fois le même fichier (ex. `article-stock.service.ts`).

Pour le bras D, mesurer en plus :

- nombre de sous-agents lancés (explorer + writer contract + un writer par couche, plus les relances) ;
- lectures dupliquées : un même fichier lu par plusieurs sous-agents (`tokenprof ui`, ventilation parent / enfants) ;
- si l’agent principal a lu des sources complètes, le run est hors protocole.

## Risques du bras D

- **Lectures dupliquées** : chaque writer relit le contrat et parfois les mêmes fichiers voisins. Le coût sous-agent peut dépasser le gain d’isolation.
- **Coût fixe de démarrage** : chaque sous-agent repart d’un contexte vide (consigne système, outils, résumé). Cinq writers + explorer, c’est six démarrages.
- **Contrat mal figé** : si les types shared ou la signature du port dérivent, les slices suivantes compilent contre un contrat périmé.
- **Conflits de fichiers** : deux writers sur le même fichier (module Nest, `packages/shared`) s’écrasent. D’où le séquentiel par défaut.

## Qualité (un run moins cher ne suffit pas)

Un run ne compte comme succès que si **tout** ceci est vrai :

- le diff expose un endpoint API de résumé matériel/stock d’un dossier (mouvements et articles liés aux interventions) ;
- les contrôles d’accès et les permissions de l’organisation sont respectés ;
- les types de réponse correspondants sont dans `@planwise/shared` ;
- les fichiers modifiés sont formatés (`npx prettier --write --log-level warn <files>`) et `npm run typecheck` passe ; `npm run format` sur tout le dépôt n’a pas été lancé ;
- pas de modification de `planwise.mdc` ;
- relecture du diff : pas de contournement (permission seulement côté UI, fuite hors organisation).

Un run moins cher mais faux est un échec. `compare --require-success` ignore les sessions non marquées pass.

## Tableau de résultats

| Bras | Run | Session parent | Modèle principal | Tokens in parent | Cache read | Tokens out | Coût parent | Sous-agents | Coût sous-agent `est.` | Cost with subagent estimate | MCP parent | Qualité (pass/fail) | Notes                                                      |
| ---- | --- | -------------- | ---------------- | ---------------- | ---------- | ---------- | ----------- | ----------- | ---------------------- | --------------------------- | ---------- | ------------------- | ---------------------------------------------------------- |
| A    | 1   |                |                  |                  |            |            |             | 0           | —                      |                             | 0          |                     |                                                            |
| A    | 2   |                |                  |                  |            |            |             | 0           | —                      |                             | 0          |                     |                                                            |
| A    | 3   |                |                  |                  |            |            |             | 0           | —                      |                             | 0          |                     |                                                            |
| B    | 1   |                |                  |                  |            |            |             | 0           | —                      |                             |            |                     |                                                            |
| B    | 2   |                |                  |                  |            |            |             | 0           | —                      |                             |            |                     |                                                            |
| B    | 3   |                |                  |                  |            |            |             | 0           | —                      |                             |            |                     |                                                            |
| C    | 1   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| C    | 2   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| C    | 3   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| C+   | 1   | 81046012       |                  | 1,63 M           |            |            | $1.0476     |             |                        |                             |            |                     | sans suffixe ; 3m10s ; mesure parent                       |
| C+   | 2   | f2bfd6b8       |                  | 1,42 M           |            |            | $0.9877     |             |                        |                             |            |                     | suffixe C+ ; 4m00s ; 0 lecture découpée ; 112 Read entiers |
| C+   | 3   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| C+H  | 1   | 15febf00       |                  | 1,22 M           |            |            | $0.8686     |             |                        |                             |            |                     | garde inactif ; composer 667,6K + 266,9K                   |
| C+H  | 2   | 8464e149       |                  | 1,52 M           |            |            | $0.9899     |             |                        |                             |            |                     | garde inactif ; composer 1,3M + 471,2K                     |
| C+H  | 3   | 2d809338       |                  | 1,43 M           |            |            | $0.9608     |             |                        |                             |            |                     | garde actif, règles parent ; Grep 76 ; patches python      |
| D    | 1   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| D    | 2   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |
| D    | 3   |                |                  |                  |            |            |             |             |                        |                             |            |                     |                                                            |

Médiane par bras (runs pass uniquement) :

| Bras | Médiane tokens in parent (hors sous-agents) | Médiane Cost with subagent estimate | Médiane sous-agents | Runs pass / 3 |
| ---- | ------------------------------------------- | ----------------------------------- | ------------------- | ------------- |
| A    |                                             |                                     |                     |               |
| B    |                                             |                                     |                     |               |
| C    |                                             |                                     |                     |               |
| C+   |                                             |                                     |                     |               |
| C+H  |                                             |                                     |                     |               |
| D    |                                             |                                     |                     |               |

Les runs C+ et C+H du 2 janvier sont mesurés au coût et aux tokens d’entrée **parent** (`tokenprof` 2.2.0, `usage import`). Variance observée d’environ ±10 %. Le garde parent n’a pas baissé le coût et a poussé l’agent vers Grep et des patches shell : il est retiré du défaut. **C+ est la config recommandée.** Le levier restant est de réduire le nombre de tours. Ces runs ne remplacent pas les 3 runs du protocole. Comparer ensuite A, C, C+ et C+H (D optionnel) sur les tokens réels par modèle après `tokenprof usage import`. Les totaux parent seuls excluent les sous-agents. Ne pas classer avec `tokenprof inspect` ≤ 2.1.5 (double comptage). Pour D, reporter aussi le nombre de sous-agents et les lectures dupliquées.

## Portée MCP des sous-agents Cursor (incertain)

Documentation Cursor (subagents, mise à jour déc. 2026) :

- fichier `.cursor/agents/*.md`, frontmatter `name`, `description`, `model`, `readonly`, `is_background` ;
- **aucun** champ `tools` ni liste d’MCP ;
- les sous-agents **héritent de tous les outils du parent**, MCP compris ;
- `readonly: true` bloque les éditions et le shell qui modifie l’état. Les runs réels ont aussi montré qu’il bloque les appels MCP (`build_context_bundle` : « This operation is not allowed in readonly mode »). L’explorer du protocole a donc `readonly: false`, avec interdiction d’éditer écrite dans le corps.

Conséquence : on ne peut pas, via le frontmatter, donner context-kit à l’explorer et le cacher à l’agent principal. Les bras C et D combinent donc :

1. consigne de prompt (l’agent principal ne doit pas appeler le MCP) ;
2. hook best-effort qui refuse `context-kit` quand `conversation_id` est celui du chat parent enregistré au `subagentStart`.

Incertitudes à vérifier au premier run C ou D :

- le payload `beforeMCPExecution` d’un sous-agent porte-t-il l’id enfant ou l’id parent ?
- `subagent_type` vaut-il `explorer` pour un agent projet ?
- les hooks MCP se déclenchent-ils pour un serveur stdio local ?

Si le hook bloque l’explorer, retirer `.cursor/hooks.json` et ne garder que la consigne de prompt, puis le noter. Si l’agent principal appelle quand même le MCP, le run est contaminé.

Les sous-agents cloud n’utilisent pas le MCP local : ce protocole vise une session Cursor locale.

## Bras E (futur, hors de ce protocole)

Si C ou C+ paraissent prometteurs, un bras E pourra reprendre D et réactiver les hooks de garde context-kit du run à 2,59 M. Ne pas le mélanger aux mesures A–D et C+.

## Hors scope

- Relancer les hooks de garde context-kit (résultat 2,59 M) dans les bras A–D, C+ et C+H.
- Publier `@planwise/context-kit` sur npm.
- Modifier `planwise.mdc`.
