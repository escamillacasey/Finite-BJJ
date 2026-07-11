# Finite BJJ

Jiu-jitsu planning dashboard that models your game as a **finite automaton**:

- **States** = positions (top / bottom / neutral × category × intent)
- **Transitions** = techniques between positions
- **Accepting paths** = submission finishes

The analyzer flags **islands** (no reliable flow in or out), **holes** (reachable but underdeveloped), and **strong points** (high proficiency + connectivity), then builds a training plan that connects the graph instead of drilling disconnected moves.

Local-first extras:

- **A-game chains** from black-belt inventory techniques
- **Session planner** (60 / 90 / 120 minutes)
- **Markdown export** for Obsidian notes

## Run locally

```bash
cd app
npm install
npm run dev
```

Open the Vite URL (usually `http://localhost:5173`). Edits to proficiency / notes stay in browser `localStorage`.

Build:

```bash
cd app
npm run build
npm run preview
```

From the repo root you can also use `npm run dev`, `npm run build`, and `npm run test:analysis`.

## Belt-rated inventory format

Paste lists like this into the dashboard (or keep them in `notes/personal/`):

```text
Takedowns - purple
- fireman’s - brown
- Double - blue
Guard passes - brown
- Knee cut / baseball slide - brown
```

Belt → proficiency: white 1 · blue 2 · purple 3 · brown 4 · black 5.

```bash
node scripts/ingest-belt-inventory.mjs notes/personal/belt-rated-game.md
```

## Obsidian notebook (local Mac)

Your personal vault lives on the Mac / iCloud path and is **not** available in managed cloud agents. On the machine that has the vault:

```bash
./scripts/sync-obsidian-vault.sh
```

Or:

1. **Dashboard UI** — **Import vault folder** / **Import .md files**
2. **CLI** — copy or symlink into `notes/obsidian/`, then:

```bash
node scripts/ingest-obsidian.mjs notes/obsidian --label personal-obsidian
```

Open-source Obsidian documentation from [MisterrQuentin/Jiujitsu-Notes](https://github.com/MisterrQuentin/Jiujitsu-Notes) is already ingested under `notes/open-source/`.

## Origins

Casey Escamilla’s 2023 notes in `bjjAutomata.py` defined the goal: visualize a gameplan that surfaces holes and strong points so training stays coherent.

The curated database in `data/game-automata.json` combines:

- Personal proficiency / focus notes (editable in the UI, persisted locally)
- [diogoseca/bjjgraph](https://github.com/diogoseca/bjjgraph) position & transition ontology
- Classic FSM edges inspired by [ianwessen/jiu-jitsu-state-machine](https://github.com/ianwessen/jiu-jitsu-state-machine)
- Graph modeling ideas from [daveyarwood/bjj-graph](https://github.com/daveyarwood/bjj-graph)

## Repo layout

```
bjjAutomata.py          # original planning notes / schema sketch
data/game-automata.json # curated automata database
app/                    # Vite + React dashboard
scripts/                # ingest + sync helpers
notes/                  # personal + open-source Obsidian notes
```
