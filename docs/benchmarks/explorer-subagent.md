# Benchmark : bundle MCP via sous-agent explorer

Protocole pour rejouer le scénario **Case Stock Summary** et comparer trois bras. Le benchmark lui-même se lance dans Cursor, sur la machine de l’opérateur. Ce dépôt ne contient pas les runs.

## Pourquoi ce test

Mi-décembre, un serveur MCP local (`context-kit`) a fourni un bundle de contexte pour éviter l’exploration. Sur une feature simple (ajout d’un champ), les tokens d’entrée sont passés d’environ 4,5 M à 2,7 M (−40 %). Sur **Case Stock Summary**, le MCP a coûté plus cher que la baseline :

| Run de référence (17 déc.)                                      | Tokens d’entrée                         |
| --------------------------------------------------------------- | --------------------------------------- |
| Baseline sans outil                                             | 3,92 M (un autre run baseline : 4,95 M) |
| MCP, 9 outils                                                   | 4,99 M puis 4,33 M                      |
| MCP, un seul outil `build_context_bundle` plafonné à ~4k tokens | 4,49 M                                  |
| Hooks Cursor seuls, sans MCP                                    | 2,59 M                                  |

Hypothèse : le bundle reste dans l’historique de l’agent principal et il est refacturé à chaque tour.

Idée à mesurer : un sous-agent **explorer** (lecture seule, modèle moins cher) appelle context-kit, puis ne renvoie à l’agent principal qu’un résumé de 5 à 15 lignes. Le gros bundle meurt avec le sous-agent.

Les tokens du sous-agent **doivent** entrer dans le total. Un contrôle séparé est en cours sur tokenprof : Cursor n’envoie souvent pas les compteurs du sous-agent, et `tokenprof compare` affiche alors une estimation `est.` distincte du coût parent mesuré. Ne pas conclure sur le seul total parent.

## État de context-kit dans ce dépôt

La PR #40 (`tools/context-kit`) a été fermée sans merge. `master` n’avait plus le serveur MCP.

Cette branche restaure le **minimum** pour relancer le MCP en local :

- sources `tools/context-kit` (le paquet `@planwise/context-kit` n’est pas publié sur npm) ;
- `.context-kit/guard-config.json` (plafond du bundle : 8 fichiers, ~4000 tokens) ;
- génération de carte adaptée à `backend/` (l’ancien candidat `services/api` ne correspond plus à l’arbre).

Non restauré, pour ne pas mélanger les leviers : hooks de garde context-kit, règle always-on, ADR. Les hooks de décembre (2,59 M) restent un résultat séparé, hors des trois bras ci-dessous.

Après clone : `npm install`, puis `node scripts/benchmark-arm.mjs B` (ou `C`) compile le kit et régénère `.context-kit/repo-map.json`.

## Scénario et prompt

Le texte **verbatim** du 17 décembre n’est ni dans la PR #40, ni dans `docs/`, ni dans l’historique git. La seule description retrouvée est : _Case Stock Summary : endpoint HTTP, agrégation inter-domaines, permissions, pagination, tests unitaires. Même repo, même prompt._

Utiliser **exactement** le prompt ci-dessous pour tous les runs de ce protocole. Si le prompt original réapparaît, le coller à la place et le noter dans le tableau.

```
Implémente un résumé de stock par dossier (Case Stock Summary).

Exigences :
- Endpoint HTTP GET qui, pour un dossier donné, agrège les mouvements de stock et les consommations d’articles liés à ce dossier et à ses interventions.
- Agrégation inter-domaines : dossiers / interventions d’un côté, stock (articles, mouvements, prestations consommées) de l’autre.
- Permissions : n’exposer le résumé qu’aux membres autorisés (lecture dossier et lecture stock / mouvements).
- Pagination au contrat existant limit / offset + total.
- Isolation organisation (organizationId vient de l’utilisateur authentifié).
- Architecture hexagonale existante : ports driving / driven, mappers purs, pas de logique Mongo dans le domaine.
- Tests unitaires backend pour le service et le controller.

Ne modifie pas planwise.mdc.
Quand tu as fini, lance les tests unitaires ciblés du code ajouté ou modifié, puis npm run format et npm run typecheck.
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
Avant d’explorer ou de modifier le code, lance le sous-agent explorer avec la tâche complète. N’appelle pas toi-même les outils MCP context-kit. Travaille uniquement à partir du résumé compact renvoyé (5 à 15 lignes). Si le résumé est incomplet, relance explorer ; ne demande pas le bundle brut.
```

## Les trois bras

| Bras | Agent principal                | MCP context-kit                                 | Sous-agent explorer    |
| ---- | ------------------------------ | ----------------------------------------------- | ---------------------- |
| A    | même modèle pour tous les runs | absent                                          | absent                 |
| B    | même modèle                    | visible, l’agent principal peut l’appeler       | absent                 |
| C    | même modèle                    | présent, réservé autant que possible à explorer | présent, lecture seule |

Garder **le même modèle d’agent principal** sur les 9 runs minimum. Les runs de décembre utilisaient `grok-4.7` en effort high : reprendre ce choix s’il est encore disponible, et le noter. L’explorer est épinglé sur `composer-2.5` (variante standard, moins chère que Fast).

Les hooks de garde context-kit restent **éteints** dans les trois bras, pour isoler MCP vs sous-agent. tokenprof sert uniquement à mesurer.

## Préparer la machine

```bash
npm install
npx tokenprof init --mode personal --yes
npx tokenprof doctor
```

Recharger la fenêtre Cursor après `tokenprof init`. Vérifier que `.tokenprof/` est ignoré par git.

Ne pas lancer `npx @planwise/context-kit init` : le paquet n’est pas publié. Le script d’bras écrit `.cursor/mcp.json` vers `tools/context-kit/dist/cli.js`.

Optionnel : ajouter `.context-kit/repo-map.json` à `.cursorignore` (déjà fait sur cette branche) pour que la carte JSON n’entre pas dans le contexte.

## Changer de bras

```bash
node scripts/benchmark-arm.mjs A
node scripts/benchmark-arm.mjs B
node scripts/benchmark-arm.mjs C
node scripts/benchmark-arm.mjs status
```

- **A** retire `.cursor/mcp.json`, retire les hooks de scope, déplace `.cursor/agents/explorer.md` vers `.cursor/benchmark-disabled/`.
- **B** compile context-kit si besoin, génère la carte, écrit `.cursor/mcp.json`, cache l’explorer.
- **C** comme B, remet `explorer.md`, écrit des hooks `subagentStart` + `beforeMCPExecution` (`scripts/benchmark-mcp-scope.mjs`).

Recharger Cursor après chaque changement. `.cursor/mcp.json` et `.cursor/hooks.json` sont gitignorés : le bras actif est un état local, pas un commit.

Si tokenprof a été installé en mode Team, ses hooks projet vivent aussi dans `.cursor/hooks.json`. Dans ce cas, préférer le mode Personal (`~/.cursor/hooks.json`) avant ce benchmark, sinon le bras C écrase le fichier projet.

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

Minimum **3 runs par bras** (9 chats). La variance de décembre (baseline 3,92 M vs 4,95 M) l’impose. Enchaîner A1 B1 C1 A2 B2 C2 A3 B3 C3 plutôt que trois A d’affilée, pour limiter un biais d’échauffement.

## Enregistrer avec tokenprof

```bash
npx tokenprof report --last 15
npx tokenprof inspect <sessionId>
npx tokenprof compare <sessionA> <sessionB> --task case-stock-summary --require-success
```

Comparer des sessions **parent**. `compare` rattache un id enfant à son parent.

Lire au minimum :

- tokens d’entrée / cache / sortie **parent** (mesurés) ;
- coût parent estimé ;
- pour le bras C : nombre de sous-agents, appels d’outils parent vs enfant, **Subagent cost estimate** et **Cost with subagent estimate**.

Si `inspect` indique que Cursor a omis les tokens enfant, reporter l’estimation `est.` **et** le total parent, sans les fusionner en silence. Un gain parent qui disparaît une fois l’estimation sous-agent ajoutée n’est pas un gain.

Vérifier aussi, pour le bras C :

- l’explorer a bien été lancé ;
- le bundle n’apparaît pas dans le transcript parent ;
- si l’agent principal a quand même appelé `build_context_bundle`, le run est contaminé : le marquer et le refaire.

## Qualité (un run moins cher ne suffit pas)

Un run ne compte comme succès que si **tout** ceci est vrai :

- le diff implémente le résumé de stock par dossier (endpoint, agrégation, permissions, pagination, isolation organisation) ;
- l’architecture hexagonale du backend est respectée ;
- les tests unitaires du code touché passent ;
- `npm run format` et `npm run typecheck` passent ;
- pas de modification de `planwise.mdc` ;
- relecture du diff : pas de contournement (logique Mongo dans le controller, liste non paginée, permission seulement côté UI).

Un run moins cher mais faux est un échec. `compare --require-success` ignore les sessions non marquées pass.

## Tableau de résultats

| Bras | Run | Session parent | Modèle principal | Tokens in parent | Cache read | Tokens out | Coût parent | Sous-agents | Coût sous-agent `est.` | Coût total `est.` | MCP parent | Qualité (pass/fail) | Notes |
| ---- | --- | -------------- | ---------------- | ---------------- | ---------- | ---------- | ----------- | ----------- | ---------------------- | ----------------- | ---------- | ------------------- | ----- |
| A    | 1   |                |                  |                  |            |            |             | 0           | —                      |                   | 0          |                     |       |
| A    | 2   |                |                  |                  |            |            |             | 0           | —                      |                   | 0          |                     |       |
| A    | 3   |                |                  |                  |            |            |             | 0           | —                      |                   | 0          |                     |       |
| B    | 1   |                |                  |                  |            |            |             | 0           | —                      |                   |            |                     |       |
| B    | 2   |                |                  |                  |            |            |             | 0           | —                      |                   |            |                     |       |
| B    | 3   |                |                  |                  |            |            |             | 0           | —                      |                   |            |                     |       |
| C    | 1   |                |                  |                  |            |            |             |             |                        |                   |            |                     |       |
| C    | 2   |                |                  |                  |            |            |             |             |                        |                   |            |                     |       |
| C    | 3   |                |                  |                  |            |            |             |             |                        |                   |            |                     |       |

Médiane par bras (runs pass uniquement) :

| Bras | Médiane tokens in parent | Médiane coût total `est.` | Runs pass / 3 |
| ---- | ------------------------ | ------------------------- | ------------- |
| A    |                          |                           |               |
| B    |                          |                           |               |
| C    |                          |                           |               |

Comparer C à A et C à B sur la médiane du **coût total estimé**, pas seulement sur les tokens parent.

## Portée MCP des sous-agents Cursor (incertain)

Documentation Cursor (subagents, mise à jour déc. 2026) :

- fichier `.cursor/agents/*.md`, frontmatter `name`, `description`, `model`, `readonly`, `is_background` ;
- **aucun** champ `tools` ni liste d’MCP ;
- les sous-agents **héritent de tous les outils du parent**, MCP compris ;
- `readonly: true` bloque les éditions et le shell qui modifie l’état ; il ne filtre pas le MCP.

Conséquence : on ne peut pas, via le frontmatter, donner context-kit à l’explorer et le cacher à l’agent principal. Le bras C combine donc :

1. consigne de prompt (l’agent principal ne doit pas appeler le MCP) ;
2. hook best-effort qui refuse `context-kit` quand `conversation_id` est celui du chat parent enregistré au `subagentStart`.

Incertitudes à vérifier au premier run C :

- le payload `beforeMCPExecution` d’un sous-agent porte-t-il l’id enfant ou l’id parent ?
- `subagent_type` vaut-il `explorer` pour un agent projet ?
- les hooks MCP se déclenchent-ils pour un serveur stdio local ?

Si le hook bloque l’explorer, retirer `.cursor/hooks.json` et ne garder que la consigne de prompt, puis le noter. Si l’agent principal appelle quand même le MCP, le run est contaminé.

Les sous-agents cloud n’utilisent pas le MCP local : ce protocole vise une session Cursor locale.

## Hors scope

- Relancer les hooks de garde context-kit (résultat 2,59 M) dans ces trois bras.
- Publier `@planwise/context-kit` sur npm.
- Modifier `planwise.mdc`.
