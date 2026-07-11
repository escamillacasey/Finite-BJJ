# Personal Obsidian vault

Drop or symlink your Obsidian BJJ notebook here, then run:

```bash
node scripts/ingest-obsidian.mjs notes/obsidian --label personal-obsidian
```

Or use **Import vault folder** in the dashboard UI (no copy required).

## What gets extracted

- Note titles / paths → position matches
- `[[wikilinks]]` → candidate transitions
- Sections like `Transition to`, `Submissions`, `Sweeps`, `Escapes`
- Optional frontmatter: `proficiency`, `confidence`, `focus`, `tags`
- Tags such as `#island`, `#strong`, `#focus`, `#a-game`

## Suggested note shape

```markdown
---
proficiency: 3
confidence: 2
focus: underhook retention
tags: [half-guard, hole]
---

# Half Guard

Primary bottom recovery. Flattened too often in live rolls.

### Transition to
- [[Dogfight Position]]
- [[Butterfly Guard]]

### Submissions
- [[Darce Control]]
```

Your vault is not committed by default (see `.gitignore`). Only the curated automata JSON is.
