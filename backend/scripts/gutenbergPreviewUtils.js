const http = require("http");
const https = require("https");

const DEFAULT_TARGET_CHARS = 15000;

/* ── backfill-specific targets ── */
const BACKFILL_WORDS_MIN = 19000;
const BACKFILL_WORDS_MAX = 20000;
// ~22k words raw headroom so we can trim down to 20k at paragraph boundary
const BACKFILL_TARGET_CHARS = 140000;

function countWords(text) {
  // Exclude the [Gutenberg] prefix tag from word count
  return String(text || "")
    .replace(/^\[Gutenberg\]\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function trimToWordLimit(text, maxWords) {
  const isGutenberg = text.startsWith("[Gutenberg]\n");
  const prefix = isGutenberg ? "[Gutenberg]\n" : "";
  const body = isGutenberg ? text.slice("[Gutenberg]\n".length) : text;

  const paragraphs = body.split("\n\n");
  let wordsSoFar = 0;
  const kept = [];

  for (const para of paragraphs) {
    const paraWords = para.trim().split(/\s+/).filter(Boolean).length;

    // If adding this paragraph overshoots and we already have enough
    if (kept.length > 0 && wordsSoFar + paraWords > maxWords && wordsSoFar >= maxWords * 0.95) break;

    // If this single paragraph is huge, cut it at sentence boundaries
    if (wordsSoFar + paraWords > maxWords) {
      const remaining = Math.max(maxWords - wordsSoFar - 1, 0);
      const paraWordsArr = para.trim().split(/\s+/);
      const slice = paraWordsArr.slice(0, remaining).join(" ");
      // Try to cut at last sentence end
      const sentenceEnd = Math.max(
        slice.lastIndexOf(". "),
        slice.lastIndexOf(".\n"),
        slice.lastIndexOf("? "),
        slice.lastIndexOf("! ")
      );
      kept.push(sentenceEnd > slice.length * 0.7 ? slice.slice(0, sentenceEnd + 1) : slice);
      break;
    }

    kept.push(para);
    wordsSoFar += paraWords;
    if (wordsSoFar >= maxWords) break;
  }

  return prefix + kept.join("\n\n").trim();
}

function validateMatch(match, expectedTitle, expectedAuthor) {
  if (!match) return { valid: false, reason: "no match found on Gutendex" };

  const tScore = titleMatchScore(expectedTitle, match.gbTitle);

  // Short titles (1–2 significant words) need exact or contains match
  const sigWords = normalize(expectedTitle)
    .split(" ")
    .filter((w) => w.length > 2);
  if (sigWords.length <= 2 && tScore < 100) {
    return {
      valid: false,
      reason: `short title "${expectedTitle}" requires exact match — got score ${tScore} for "${match.gbTitle}"`,
    };
  }

  // Longer titles need a solid title score
  if (tScore < 70) {
    return {
      valid: false,
      reason: `title score ${tScore} too low for "${match.gbTitle}" (expected "${expectedTitle}")`,
    };
  }

  // Author must contribute something
  if (expectedAuthor && match.gbAuthors) {
    const aScore = authorMatchScore(expectedAuthor, match.gbAuthors);
    if (aScore === 0) {
      return {
        valid: false,
        reason: `author "${expectedAuthor}" not found in Gutenberg authors [${match.gbAuthors.join(", ")}]`,
      };
    }
  }

  return { valid: true, tScore, gbTitle: match.gbTitle, gutenbergId: match.gutenbergId };
}

function httpGet(url, maxBytes = 800000) {
  const safeUrl = url.startsWith("http://") ? `https://${url.slice(7)}` : url;
  const client = safeUrl.startsWith("https://") ? https : http;

  return new Promise((resolve, reject) => {
    const req = client.get(safeUrl, { timeout: 20000 }, (res) => {
      if ((res.statusCode === 301 || res.statusCode === 302) && res.headers.location) {
        return httpGet(res.headers.location, maxBytes).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        res.destroy();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }

      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
        if (data.length >= maxBytes) res.destroy();
      });
      res.on("end", () => resolve(data));
      res.on("close", () => resolve(data));
      res.on("error", reject);
    });

    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error(`Timeout: ${url}`));
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''"`“”‘’.,:;!?()[\]{}_\-/\\]/g, " ")
    .replace(/\b(the|a|an|le|la|les|der|die|das|el|los|las|un|une|des)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleMatchScore(dbTitle, gbTitle) {
  const db = normalize(dbTitle);
  const gb = normalize(gbTitle);
  if (!db || !gb) return 0;
  if (db === gb) return 120;
  if (gb.includes(db) || db.includes(gb)) return 100;

  const dbWords = db.split(" ").filter((word) => word.length > 2);
  const gbWords = gb.split(" ").filter((word) => word.length > 2);
  if (!dbWords.length || !gbWords.length) return 0;

  const gbSet = new Set(gbWords);
  const overlap = dbWords.filter((word) => gbSet.has(word)).length;
  const ratio = overlap / dbWords.length;

  return ratio >= 0.75 ? 85 : ratio >= 0.6 ? 70 : ratio >= 0.45 ? 50 : 0;
}

function authorMatchScore(dbAuthor, resultAuthors = []) {
  const db = normalize(dbAuthor);
  if (!db) return 0;

  const result = resultAuthors.map((author) => normalize(author?.name || author)).join(" ");
  if (!result) return 0;
  if (result.includes(db) || db.includes(result)) return 40;

  const dbTokens = db.split(" ").filter((token) => token.length > 2);
  const resultTokens = new Set(result.split(" ").filter((token) => token.length > 2));
  const overlap = dbTokens.filter((token) => resultTokens.has(token)).length;
  if (!dbTokens.length) return 0;

  const ratio = overlap / dbTokens.length;
  return ratio >= 0.6 ? 30 : ratio >= 0.34 ? 18 : 0;
}

function findHtmlUrl(formats = {}) {
  if (formats["text/html; charset=us-ascii"]) return formats["text/html; charset=us-ascii"];
  if (formats["text/html; charset=utf-8"]) return formats["text/html; charset=utf-8"];

  for (const [key, value] of Object.entries(formats)) {
    if (key.startsWith("text/html") && typeof value === "string") return value;
  }
  return null;
}

function findTextUrl(formats = {}) {
  const preferred = [
    "text/plain; charset=utf-8",
    "text/plain; charset=us-ascii",
    "text/plain; charset=iso-8859-1",
    "text/plain",
  ];

  for (const key of preferred) {
    if (formats[key]) return formats[key];
  }

  for (const [key, value] of Object.entries(formats)) {
    if (key.startsWith("text/plain") && typeof value === "string") return value;
  }
  return null;
}

async function searchGutendex(title, author, options = {}) {
  const maxResults = options.maxResults || 25;
  const query = encodeURIComponent(`${title} ${author || ""}`).replace(/%20/g, "+");
  const url = `https://gutendex.com/books/?search=${query}`;
  const raw = await httpGet(url, 1000000);
  const json = JSON.parse(raw);
  const results = Array.isArray(json.results) ? json.results.slice(0, maxResults) : [];
  if (!results.length) return null;

  let best = null;
  let bestScore = 0;

  for (const result of results) {
    const score =
      titleMatchScore(title, result.title || "") +
      authorMatchScore(author, result.authors || []);

    if (score > bestScore) {
      bestScore = score;
      best = result;
    }
  }

  if (!best || bestScore < 60) return null;

  const formats = best.formats || {};
  const htmlUrl = findHtmlUrl(formats);
  const textUrl = findTextUrl(formats);
  if (!htmlUrl && !textUrl) return null;

  return {
    gutenbergId: best.id,
    score: bestScore,
    gbTitle: best.title || "",
    gbAuthors: (best.authors || []).map((a) => a.name || String(a)),
    htmlUrl,
    textUrl,
  };
}

function decodeHtmlEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&[a-z]+;/gi, " ");
}

function stripTags(value) {
  return decodeHtmlEntities(String(value || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function normalizePreviewBlock(block) {
  return String(block || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function isLikelyMetadataBlock(block) {
  const text = String(block || "").trim();
  if (!text) return true;

  const compact = text.replace(/\n/g, " ").trim();
  return (
    /^\[illustration(?::.*)?\]$/i.test(compact) ||
    /^note:/i.test(compact) ||
    /html version/i.test(compact) ||
    /includes the original illustrations/i.test(compact) ||
    /distributed proofreading/i.test(compact) ||
    /project gutenberg/i.test(compact) ||
    /^list of illustrations$/i.test(compact) ||
    /^illustrated by\b/i.test(compact) ||
    /^books by\b/i.test(compact) ||
    /^this audio reading/i.test(compact) ||
    /^audio reading/i.test(compact) ||
    /librivox/i.test(compact) ||
    /internet archive/i.test(compact) ||
    /produced by/i.test(compact) ||
    /transcribed by/i.test(compact) ||
    /^[\d\s.,-]{4,}$/.test(compact) ||
    (/^[A-Z\s.,'’:-]{3,}$/.test(compact) && compact.length < 90 && !/\bchapter\b/i.test(compact))
  );
}

function isTocEntryLine(line) {
  const value = String(line || "").trim();
  if (!value) return false;

  return (
    /^chapter$/i.test(value) ||
    /^(foreword|prefatory notice|introduction|prologue|epilogue|preface)$/i.test(value) ||
    /^(chapter|part|book|volume|vol\.)\s+[ivxlcdm\d]+/i.test(value) ||
    /^(chapter|part|book|volume|vol\.)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(value) ||
    /^[ivxlcdm\d]+\.\s+/i.test(value) ||
    /^[ivxlcdm\d]+\s{2,}/i.test(value) ||
    /^[A-Z][A-Z\s'’:-]{3,}$/.test(value)
  );
}

function isReadingHeading(block) {
  const compact = String(block || "").replace(/^\[H\]/, "").replace(/\n/g, " ").trim();
  if (!compact) return false;

  return (
    /^(chapter|book|part|volume|vol\.)\s+[ivxlcdm\d]+/i.test(compact) ||
    /^(chapter|part|book|volume|vol\.)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(compact) ||
    /^(foreword|prefatory notice|introduction|prologue|epilogue|preface)$/i.test(compact) ||
    /^[ivxlcdm]{1,8}$/i.test(compact) ||
    /^\d{1,3}\.$/.test(compact) ||
    /^\d{1,3}\.\s+/.test(compact)
  );
}

function isPrimaryNarrativeHeading(block) {
  const compact = String(block || "").replace(/^\[H\]/, "").replace(/\n/g, " ").trim();
  if (!compact) return false;

  return (
    /^(chapter|book|part|volume|vol\.)\s+[ivxlcdm\d]+/i.test(compact) ||
    /^(chapter|part|book|volume|vol\.)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(compact) ||
    /^[ivxlcdm]{1,8}$/i.test(compact) ||
    /^\d{1,3}\.$/.test(compact)
  );
}

function isProseBlock(block) {
  const compact = String(block || "").replace(/\n/g, " ").trim();
  return /[a-z]{4,}/.test(compact) && compact.length >= 120;
}

function buildPreviewContent({ tocLines, narrativeBlocks }, targetChars = DEFAULT_TARGET_CHARS) {
  const tocSection = tocLines.length ? `Contents\n\n${tocLines.join("\n")}\n\n` : "";
  const narrativeLines = narrativeBlocks.map((block) => {
    if (isReadingHeading(block)) return `[H]${block.replace(/^\[H\]/, "").replace(/\n/g, " ").trim()}`;
    return block.replace(/\n/g, " ").replace(/\s+/g, " ").trim();
  });

  let narrative = narrativeLines.filter(Boolean).join("\n\n");
  const basePrefix = "[Gutenberg]\n";
  const reserved = basePrefix.length + tocSection.length;
  const availableChars = Math.max(targetChars - reserved, Math.floor(targetChars * 0.72));

  if (narrative.length > availableChars) {
    const cut = narrative.lastIndexOf("\n\n", availableChars);
    narrative = narrative.slice(0, cut > 0 ? cut : availableChars);
  }

  return `${basePrefix}${tocSection}${narrative.trim()}`.trim();
}

function cleanPreviewContent(rawPreview, targetChars = DEFAULT_TARGET_CHARS) {
  const raw = String(rawPreview || "").trim();
  if (!raw) return null;

  const normalized = raw
    .replace(/^\[Gutenberg\]\s*/i, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const blocks = normalized
    .split(/\n{2,}/)
    .map(normalizePreviewBlock)
    .filter(Boolean);

  if (!blocks.length) return null;

  const contentsIndex = blocks.findIndex((block) => /^contents\.?$/i.test(block.replace(/\n/g, " ").trim()));
  let tocLines = [];
  let readingStartIndex = 0;

  if (contentsIndex >= 0) {
    let cursor = contentsIndex + 1;
    while (cursor < blocks.length) {
      const candidate = blocks[cursor];
      const lines = candidate
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const entryLines = lines.filter(isTocEntryLine);

      if (entryLines.length > 0) {
        tocLines.push(...entryLines.filter((line) => !/^chapter$/i.test(line)));
        cursor += 1;
        continue;
      }

      if (isLikelyMetadataBlock(candidate)) {
        cursor += 1;
        continue;
      }

      break;
    }
    readingStartIndex = cursor;
  }

  const readingBlocks = blocks.slice(readingStartIndex);
  const narrativeStart = readingBlocks.findIndex(isPrimaryNarrativeHeading);
  const fallbackStart = readingBlocks.findIndex((block) => isReadingHeading(block) || isProseBlock(block));
  const startIndex = narrativeStart >= 0 ? narrativeStart : fallbackStart >= 0 ? fallbackStart : 0;

  const narrativeBlocks = readingBlocks
    .slice(startIndex)
    .filter((block, index) => !isLikelyMetadataBlock(block) || index > 0);

  if (!narrativeBlocks.length) return null;

  return buildPreviewContent({ tocLines, narrativeBlocks }, targetChars);
}

function extractPreviewFromText(rawText, targetChars = DEFAULT_TARGET_CHARS) {
  const raw = String(rawText || "");
  if (!raw) return null;

  const startMarkers = [
    /\*\*\* ?START OF THE PROJECT GUTENBERG/i,
    /\*\*\* ?START OF THIS PROJECT GUTENBERG/i,
  ];

  let contentStart = 0;
  for (const marker of startMarkers) {
    const match = raw.match(marker);
    if (match) {
      contentStart = raw.indexOf("\n", match.index) + 1;
      break;
    }
  }

  let content = raw.slice(contentStart).trimStart();
  return cleanPreviewContent(`[Gutenberg]\n${content}`, targetChars);
}

function extractPreviewFromHtml(html, targetChars = DEFAULT_TARGET_CHARS) {
  let value = String(html || "");
  if (!value) return null;

  value = value.replace(/<script[\s\S]*?<\/script>/gi, "");
  value = value.replace(/<style[\s\S]*?<\/style>/gi, "");
  value = value.replace(/<div[^>]*id=["']?pg-header["']?[\s\S]*?<\/div>/gi, "");
  value = value.replace(/<pre[\s\S]*?<\/pre>/gi, "");
  value = value.replace(/<table[\s\S]*?<\/table>/gi, "");
  value = value.replace(/<div[^>]*class=["'][^"']*\b(nav|toc|pgfooter)[^"']*["'][\s\S]*?<\/div>/gi, "");

  const parts = [];
  const headingRe = /<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match;

  while ((match = headingRe.exec(value)) !== null) {
    if (/<a\s[^>]*href/i.test(match[2])) continue;
    const text = stripTags(match[2]);
    if (!text || text.length > 180) continue;
    parts.push({ index: match.index, text });
  }

  const paraRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  while ((match = paraRe.exec(value)) !== null) {
    const inner = match[1];
    const linkChars = (inner.match(/<a\s[^>]*href[\s\S]*?<\/a>/gi) || []).join("").length;
    if (linkChars > inner.length * 0.6) continue;
    const text = stripTags(inner);
    if (text.length < 20) continue;
    parts.push({ index: match.index, text });
  }

  parts.sort((left, right) => left.index - right.index);
  const blocks = parts.map((part) => part.text).filter(Boolean);
  if (!blocks.length) return null;

  return cleanPreviewContent(`[Gutenberg]\n${blocks.join("\n\n")}`, targetChars);
}

async function fetchPreviewFromMatch(match, targetChars = DEFAULT_TARGET_CHARS, options = {}) {
  const { htmlMaxBytes = 500000, textMaxBytes = 300000 } = options;

  if (match?.htmlUrl) {
    try {
      const html = await httpGet(match.htmlUrl, htmlMaxBytes);
      const preview = extractPreviewFromHtml(html, targetChars);
      if (preview) return { preview, source: "html" };
    } catch {
      // fall through to TXT
    }
  }

  if (match?.textUrl) {
    const text = await httpGet(match.textUrl, textMaxBytes);
    const preview = extractPreviewFromText(text, targetChars);
    if (preview) return { preview, source: "text" };
  }

  return { preview: null, source: null };
}

module.exports = {
  DEFAULT_TARGET_CHARS,
  BACKFILL_WORDS_MIN,
  BACKFILL_WORDS_MAX,
  BACKFILL_TARGET_CHARS,
  httpGet,
  sleep,
  normalize,
  titleMatchScore,
  authorMatchScore,
  countWords,
  trimToWordLimit,
  validateMatch,
  findHtmlUrl,
  findTextUrl,
  searchGutendex,
  cleanPreviewContent,
  extractPreviewFromText,
  extractPreviewFromHtml,
  fetchPreviewFromMatch,
};
