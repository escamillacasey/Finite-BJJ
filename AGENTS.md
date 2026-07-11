# AGENTS.md

## Cursor Cloud specific instructions

### Project overview
This repo is the early stub of a **BJJ Flow Chart Generator** (see `bjjAutomata.py`).
Its purpose is to visualize a Brazilian Jiu-Jitsu gameplan as a flow chart of
position transitions.

### Current state (important)
- `bjjAutomata.py` currently contains **only a docstring and design comments** — there
  is no executable code, no functions, no imports, and no external dependencies yet.
- There are **no services**, no server, no database, and no frontend/backend to run.
- The comments note the data format (XML/JSON/SQL) and visualization approach
  (likely `matplotlib.pyplot`) are still undecided and not yet implemented.

### Environment / how to run
- Language: Python 3 (validated with Python 3.12).
- No dependency manifest exists (`requirements.txt`, `pyproject.toml`, etc.), so no
  install step is required today. The startup update script guards for a future
  `requirements.txt` and installs it only if present.
- Run: `python3 bjjAutomata.py` — it executes and exits 0 with no output (all comments).
- Syntax/build check: `python3 -m py_compile bjjAutomata.py`.
- If/when plotting is added, `matplotlib` is the likely dependency (add it to a
  `requirements.txt` so the update script picks it up automatically).
