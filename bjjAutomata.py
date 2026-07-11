'''
BJJ Flow Chart Generator / Finite Automata Planner
@author Casey Escamilla
@date 20230726
@updated 20260711

Purpose: Display in an easily understandable visual format a gameplan which
identifies holes and strong points as well as areas to be focused on in order
to create a more sound game.

Implementation: see the Vite dashboard in /app and the curated automata
database in /data/game-automata.json.

Model
-----
Positions are states. Techniques are transitions. Submissions are accepting
(terminal) outcomes.

Database fields (realized in game-automata.json):
  - position start / position end / move name
  - position facets: aspect (top/bottom/neutral),
    category (guard/mount/side/back/...),
    intent (defending/attacking/neutral)
  - personal proficiency, confidence, notes, focus

Analysis
--------
  - Islands: states with no in-flow and/or no out-flow
  - Holes: reachable states with weak skill or sparse exits
  - Strong points: high proficiency hubs with real connectivity
  - Training plan: connect islands, patch holes, leverage strengths

Visualization: interactive state diagram in the web dashboard (React Flow).
'''
