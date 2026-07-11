# Finite BJJ

Jiu-jitsu planning dashboard that models your game as a **finite automaton**:

- **States** = positions (top / bottom / neutral × category × intent)
- **Transitions** = techniques between positions
- **Accepting paths** = submission finishes

The analyzer flags **islands** (no reliable flow in or out), **holes** (reachable but underdeveloped), and **strong points** (high proficiency + connectivity), then builds a training plan that connects the graph instead of drilling disconnected moves.

## Origins

Casey Escamilla’s 2023 notes in `bjjAutomata.py` defined the goal: visualize a gameplan that surfaces holes and strong points so training stays coherent.

The curated database in `data/game-automata.json` combines:

- Personal proficiency / focus notes (editable in the UI, persisted locally)
- [diogoseca/bjjgraph](https://github.com/diogoseca/bjjgraph) position & transition ontology
- Classic FSM edges inspired by [ianwessen/jiu-jitsu-state-machine](https://github.com/ianwessen/jiu-jitsu-state-machine)
- Graph modeling ideas from [daveyarwood/bjj-graph](https://github.com/daveyarwood/bjj-graph)

## Run

```bash
cd app
npm install
npm run dev
```

Build:

```bash
cd app
npm run build
npm run preview
```

## Repo layout

```
bjjAutomata.py          # original planning notes / schema sketch
data/game-automata.json # curated automata database
app/                    # Vite + React dashboard
```
