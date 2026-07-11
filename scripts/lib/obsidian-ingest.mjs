// src/lib/obsidian.ts
var SKIP_DIR = /(^|\/)(\.obsidian|templates?|excalidraw|attachments?|assets|images?)(\/|$)/i;
var SKIP_FILE = /^(readme|home|index|moc|map of content|current focus|training ideas|template)/i;
function slugify(name) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function parseFrontmatter(raw) {
  if (!raw.startsWith("---")) return { frontmatter: {}, body: raw };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { frontmatter: {}, body: raw };
  const yaml = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).replace(/^\n/, "");
  const frontmatter = {};
  for (const line of yaml.split("\n")) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim().replace(/^["']|["']$/g, "");
    if (val === "true") val = true;
    else if (val === "false") val = false;
    else if (/^\d+$/.test(String(val))) val = Number(val);
    else if (String(val).startsWith("[") && String(val).endsWith("]")) {
      val = String(val).slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    }
    frontmatter[key] = val;
  }
  return { frontmatter, body };
}
function extractWikilinks(text) {
  const links = [];
  const re = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let m;
  while (m = re.exec(text)) {
    links.push(m[1].trim());
  }
  return [...new Set(links)];
}
function extractTags(text, frontmatter) {
  const tags = /* @__PURE__ */ new Set();
  const fm = frontmatter.tags;
  if (Array.isArray(fm)) fm.forEach((t) => tags.add(String(t).replace(/^#/, "")));
  if (typeof fm === "string") fm.split(/[,\s]+/).filter(Boolean).forEach((t) => tags.add(t.replace(/^#/, "")));
  const re = /(^|\s)#([A-Za-z][\w/-]*)/g;
  let m;
  while (m = re.exec(text)) tags.add(m[2]);
  return [...tags];
}
function extractSections(body) {
  const sections = {};
  const lines = body.split(/\r?\n/);
  let current = "body";
  sections[current] = [];
  for (const line of lines) {
    const heading = line.match(/^#{1,6}\s+(.+)$/) || line.match(/^\*\*(.+?)\*\*\s*$/);
    if (heading) {
      current = heading[1].trim().toLowerCase();
      if (!sections[current]) sections[current] = [];
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    if (bullet) {
      const item = bullet[1].replace(/!\[\[.*?\]\]/g, "").replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, "").trim();
      if (item && !/^example$/i.test(item) && item !== "-") {
        sections[current].push(item);
      }
    }
  }
  return sections;
}
function parseNote(path, raw) {
  const normalized = path.replace(/\\/g, "/");
  if (SKIP_DIR.test(normalized)) return null;
  if (!normalized.toLowerCase().endsWith(".md")) return null;
  const base = normalized.split("/").pop().replace(/\.md$/i, "");
  if (SKIP_FILE.test(base)) return null;
  const { frontmatter, body } = parseFrontmatter(raw);
  const title = String(frontmatter.title ?? base).trim();
  if (!title) return null;
  return {
    path: normalized,
    title,
    body,
    frontmatter,
    tags: extractTags(body, frontmatter),
    wikilinks: extractWikilinks(body),
    sections: extractSections(body)
  };
}
function buildPositionIndex(positions) {
  const index = /* @__PURE__ */ new Map();
  for (const p of positions) {
    index.set(slugify(p.id), p.id);
    index.set(slugify(p.name), p.id);
    const aliases = [
      p.name.replace(/ Guard$/i, ""),
      p.name.replace(/ Control$/i, ""),
      p.name.replace(/^The /i, "")
    ];
    for (const a of aliases) index.set(slugify(a), p.id);
  }
  const extras = {
    "full-guard": "closed-guard",
    guard: "closed-guard",
    "closed-full-guard": "closed-guard",
    "side-mount": "side-control",
    "side-control": "side-control",
    "kesa": "kesa-gatame",
    "scarf-hold": "kesa-gatame",
    "knee-on-stomach": "knee-on-belly",
    "knee-ride": "knee-on-belly",
    "back-mount": "back-control",
    "rear-mount": "back-control",
    "dlr": "de-la-riva-guard",
    "de-la-riva": "de-la-riva-guard",
    "single-leg-x": "single-leg-x-guard",
    "slx": "single-leg-x-guard",
    "ashi": "ashi-garami",
    "ashi-garami-single-leg-x": "single-leg-x-guard",
    "50-50": "50-50-guard",
    "5050": "50-50-guard",
    "half-guard-knee-shield": "knee-shield-half-guard",
    "knee-shield": "knee-shield-half-guard",
    "standing": "standing-position",
    "s-mount": "s-mount",
    "smount": "s-mount",
    "rnc": "back-control",
    "rear-naked": "back-control",
    "triangle": "triangle-control",
    "omoplata": "omoplata-control",
    "armbar": "armbar-control",
    "kimura": "kimura-trap",
    "darce": "darce-control",
    "anaconda": "anaconda-control",
    "guillotine": "guillotine-control",
    "front-headlock": "front-headlock",
    "x-guard": "x-guard",
    "k-guard": "k-guard",
    "honey-hole": "honey-hole",
    "inside-sankaku": "inside-sankaku",
    "north-south": "north-south",
    mount: "mount",
    turtle: "turtle",
    clinch: "clinch"
  };
  for (const [k, v] of Object.entries(extras)) {
    if (!index.has(k)) index.set(k, v);
  }
  return index;
}
function resolvePositionId(title, index) {
  const slug = slugify(title);
  if (index.has(slug)) return index.get(slug);
  const trimmed = slug.replace(/-(from|to|sweep|pass|escape|entry|setup|variation)-.*$/, "").replace(/-(sweep|pass|escape|entry|setup)$/, "");
  if (index.has(trimmed)) return index.get(trimmed);
  for (const [k, id] of index) {
    if (slug.includes(k) && k.length >= 5) return id;
  }
  return null;
}
function sectionItems(sections, keys) {
  const out = [];
  for (const [name, items] of Object.entries(sections)) {
    if (keys.some((k) => name.includes(k))) out.push(...items);
  }
  return out;
}
function inferProficiency(frontmatter, tags, body) {
  if (typeof frontmatter.proficiency === "number") return clamp(frontmatter.proficiency, 1, 5);
  if (typeof frontmatter.skill === "number") return clamp(frontmatter.skill, 1, 5);
  if (tags.includes("strong") || tags.includes("a-game")) return 4;
  if (tags.includes("island") || tags.includes("weak") || tags.includes("hole")) return 1;
  if (tags.includes("focus") || tags.includes("drilling")) return 2;
  if (/need to (work|drill|learn)|struggle|island|never hits/i.test(body)) return 2;
  if (/go-to|reliable|strong|comfortable|primary/i.test(body)) return 4;
  return void 0;
}
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}
function summarizeBody(body, max = 420) {
  const cleaned = body.replace(/!\[\[.*?\]\]/g, "").replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^#{1,6}\s+/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  if (cleaned.length <= max) return cleaned;
  return cleaned.slice(0, max).replace(/\s+\S*$/, "") + "\u2026";
}
function enrichFromNotes(notes, positions) {
  const index = buildPositionIndex(positions);
  const enrichments = [];
  const unmatched = [];
  let inferredTransitions = 0;
  let inferredSubmissions = 0;
  for (const note of notes) {
    const positionId = resolvePositionId(note.title, index);
    if (!positionId) {
      const fromMatch = note.title.match(/(.+)\s+from\s+(.+)/i);
      if (fromMatch) {
        const toId = resolvePositionId(fromMatch[1], index);
        const fromId = resolvePositionId(fromMatch[2], index);
        if (fromId && toId) {
          enrichments.push({
            positionId: fromId,
            title: note.title,
            notes: summarizeBody(note.body) || `Technique note: ${note.title}`,
            focus: note.title,
            tags: note.tags,
            outboundLinks: note.wikilinks,
            transitions: [{ name: note.title, toTitle: fromMatch[1], kind: "technique" }],
            submissions: /choke|bar|lock|triangle|kimura|guillotine|hook|slicer/i.test(note.title) ? [note.title] : [],
            sourcePath: note.path
          });
          inferredTransitions++;
          continue;
        }
      }
      unmatched.push(note.title);
      continue;
    }
    const transitionItems = sectionItems(note.sections, [
      "transition",
      "top player",
      "bottom player",
      "passing",
      "sweep",
      "escape"
    ]);
    const submissionItems = sectionItems(note.sections, ["submission", "finish", "attack"]);
    const focusItems = sectionItems(note.sections, ["focus", "key detail", "drill", "pros", "cons"]);
    const transitions = [
      ...note.wikilinks.map((link) => ({ name: `Link \u2192 ${link}`, toTitle: link, kind: "wikilink" })),
      ...transitionItems.map((item) => ({
        name: item,
        toTitle: item.replace(/^(transition to|to)\s+/i, ""),
        kind: "section"
      }))
    ];
    inferredTransitions += transitions.length;
    inferredSubmissions += submissionItems.length;
    const fmFocus = typeof note.frontmatter.focus === "string" ? note.frontmatter.focus : "";
    enrichments.push({
      positionId,
      title: note.title,
      notes: summarizeBody(note.body),
      focus: fmFocus || focusItems[0] || (note.tags.includes("focus") ? `From vault: ${note.title}` : ""),
      proficiency: inferProficiency(note.frontmatter, note.tags, note.body),
      confidence: typeof note.frontmatter.confidence === "number" ? clamp(note.frontmatter.confidence, 1, 5) : void 0,
      tags: note.tags,
      outboundLinks: note.wikilinks,
      transitions,
      submissions: submissionItems,
      sourcePath: note.path
    });
  }
  const byPos = /* @__PURE__ */ new Map();
  for (const e of enrichments) {
    const prev = byPos.get(e.positionId);
    if (!prev) {
      byPos.set(e.positionId, e);
      continue;
    }
    byPos.set(e.positionId, {
      ...prev,
      notes: [prev.notes, e.notes].filter(Boolean).join("\n\n"),
      focus: prev.focus || e.focus,
      proficiency: e.proficiency ?? prev.proficiency,
      confidence: e.confidence ?? prev.confidence,
      tags: [.../* @__PURE__ */ new Set([...prev.tags, ...e.tags])],
      outboundLinks: [.../* @__PURE__ */ new Set([...prev.outboundLinks, ...e.outboundLinks])],
      transitions: [...prev.transitions, ...e.transitions],
      submissions: [.../* @__PURE__ */ new Set([...prev.submissions, ...e.submissions])],
      sourcePath: `${prev.sourcePath}; ${e.sourcePath}`
    });
  }
  return {
    notes,
    enrichments: [...byPos.values()],
    unmatched,
    stats: {
      noteCount: notes.length,
      matchedPositions: byPos.size,
      inferredTransitions,
      inferredSubmissions
    }
  };
}
function parseVaultFiles(files) {
  const notes = [];
  for (const f of files) {
    const note = parseNote(f.path, f.content);
    if (note) notes.push(note);
  }
  return notes;
}
export {
  buildPositionIndex,
  enrichFromNotes,
  extractSections,
  extractTags,
  extractWikilinks,
  parseFrontmatter,
  parseNote,
  parseVaultFiles,
  resolvePositionId,
  slugify
};
