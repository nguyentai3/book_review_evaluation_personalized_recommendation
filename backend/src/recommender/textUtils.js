
const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "each",
  "for",
  "from",
  "get",
  "got",
  "has",
  "have",
  "had",
  "he",
  "her",
  "here",
  "him",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "just",
  "may",
  "me",
  "might",
  "more",
  "most",
  "much",
  "must",
  "my",
  "no",
  "nor",
  "not",
  "now",
  "of",
  "off",
  "on",
  "only",
  "or",
  "other",
  "our",
  "out",
  "own",
  "same",
  "she",
  "should",
  "so",
  "some",
  "such",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "to",
  "too",
  "under",
  "until",
  "up",
  "very",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "who",
  "whom",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
  "yours",
]);

const normalizeText = (text) => {
  if (!text) return "";
  return text
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0111]/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
};

const stemEnglishToken = (token) => {
  if (!token) return "";
  if (token.length <= 3) return token;

  let stem = token;

  const step1Rules = [
    [/sses$/i, "ss"],
    [/ies$/i, "y"],
    [/ied$/i, "y"],
    [/xes$/i, "x"],
    [/zes$/i, "z"],
    [/ches$/i, "ch"],
    [/shes$/i, "sh"],
    [/([^s])s$/i, "$1"],
  ];

  for (const [pattern, replacement] of step1Rules) {
    if (pattern.test(stem)) {
      const candidate = stem.replace(pattern, replacement);
      if (candidate.length >= 3) stem = candidate;
      break;
    }
  }

  const vowelBefore = /[aeiouy]/i;
  const step2Rules = [
    [/ingly$/i, ""],
    [/edly$/i, ""],
    [/ing$/i, ""],
    [/ed$/i, ""],
  ];

  for (const [pattern, replacement] of step2Rules) {
    if (stem.length <= 4) break;
    if (pattern.test(stem)) {
      const candidate = stem.replace(pattern, replacement);
      if (candidate.length >= 3 && vowelBefore.test(candidate)) {
        stem = candidate;
      }
      break;
    }
  }

  const step3Rules = [
    [/ization$/i, "ize"],
    [/ational$/i, "ate"],
    [/fulness$/i, "ful"],
    [/ousness$/i, "ous"],
    [/iveness$/i, "ive"],
    [/tional$/i, "tion"],
    [/biliti$/i, "ble"],
    [/ation$/i, "ate"],
    [/ment$/i, ""],
    [/ness$/i, ""],
    [/less$/i, ""],
    [/ly$/i, ""],
  ];

  for (const [pattern, replacement] of step3Rules) {
    if (stem.length <= 4) break;
    if (pattern.test(stem)) {
      const candidate = stem.replace(pattern, replacement);
      if (candidate.length >= 3) stem = candidate;
      break;
    }
  }

  return stem;
};

const buildBigrams = (words) => {
  const bigrams = [];
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.push(`${words[i]}_${words[i + 1]}`);
  }
  return bigrams;
};

const tokenize = (text) => {
  if (!text) return [];
  const words = normalizeText(text)
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => token.length > 1)
    .filter((token) => !STOPWORDS.has(token));

  const unigrams = words
    .map((token) => stemEnglishToken(token))
    .filter((token) => token.length > 1)
    .filter((token) => !STOPWORDS.has(token));

  return [...unigrams, ...buildBigrams(unigrams)];
};

const repeatField = (value, times) => {
  if (!value || times <= 0) return "";
  return Array(times).fill(value).join(" ");
};

const buildDocumentText = (book) => {
  return [
    repeatField(book.title, 3),
    repeatField(book.author, 3),
    repeatField(book.category, 2),
    repeatField(book.description, 1),
  ]
    .filter(Boolean)
    .join(" ");
};

module.exports = {
  tokenize,
  buildDocumentText,
  normalizeText,
  stemEnglishToken,
  buildBigrams,
};
