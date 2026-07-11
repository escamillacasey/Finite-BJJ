# Personal Obsidian vault

Casey’s vault (local Mac / iCloud):

```
/Users/hellbentactual/Library/Mobile Documents/iCloud~md~obsidian/Documents/BJJ/BJJ
```

That path is only visible on the Mac. From a checkout **on that machine**:

```bash
./scripts/sync-obsidian-vault.sh
```

Or pass another path:

```bash
./scripts/sync-obsidian-vault.sh "/path/to/vault"
```

This copies markdown into `notes/obsidian/vault/` (gitignored) and runs ingest into `data/game-automata.json`.

## Dashboard import (no CLI)

In the app, use **Import vault folder** and select the same Obsidian folder.

## What gets extracted

- Note titles / paths → position matches
- `[[wikilinks]]` → candidate transitions
- Sections like `Transition to`, `Submissions`, `Sweeps`, `Escapes`
- Optional frontmatter: `proficiency`, `confidence`, `focus`, `tags`
- Tags such as `#island`, `#strong`, `#focus`, `#a-game`
