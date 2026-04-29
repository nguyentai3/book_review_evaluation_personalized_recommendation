
const { tokenize } = require("./textUtils");

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

// loc tu qua hiem (minDf) va tu qua pho bien (maxDf) de giam noise
const resolveTfIdfOptions = (documents, options = {}) => {
  const docCount = documents.length || 1;
  const minDfRaw = Number(options.minDf);
  const maxDfRaw = Number(options.maxDf);
  const maxDfRatioRaw = Number(options.maxDfRatio);

  const minDf = Number.isFinite(minDfRaw)
    ? clamp(Math.floor(minDfRaw), 1, docCount)
    : 1;

  const maxDfRatio = Number.isFinite(maxDfRatioRaw)
    ? clamp(maxDfRatioRaw, 0, 1)
    : 0.95;

  const defaultMaxDf = clamp(Math.floor(docCount * maxDfRatio), minDf, docCount);
  const maxDf = Number.isFinite(maxDfRaw)
    ? clamp(Math.floor(maxDfRaw), minDf, docCount)
    : defaultMaxDf;

  return { minDf, maxDf };
};

const buildTfIdfVectors = (documents, options = {}) => {
  const docTokens = documents.map((doc) => tokenize(doc.text));
  const docCount = documents.length || 1;
  const { minDf, maxDf } = resolveTfIdfOptions(documents, options);
  const termDocCounts = new Map();

  docTokens.forEach((tokens) => {
    const uniqueTerms = new Set(tokens);
    uniqueTerms.forEach((term) => {
      termDocCounts.set(term, (termDocCounts.get(term) || 0) + 1);
    });
  });

  const idf = new Map();
  termDocCounts.forEach((docFrequency, term) => {
    if (docFrequency < minDf || docFrequency > maxDf) {
      return;
    }
    const value = Math.log((docCount + 1) / (docFrequency + 1)) + 1;
    idf.set(term, value);
  });

  const vectors = documents.map((doc, index) => {
    const tokens = docTokens[index];
    const termCounts = new Map();

    tokens.forEach((term) => {
      termCounts.set(term, (termCounts.get(term) || 0) + 1);
    });

    const totalTerms = tokens.length || 1;
    const vector = new Map();
    termCounts.forEach((count, term) => {
      const tf = count / totalTerms;
      const weight = tf * (idf.get(term) || 0);
      if (weight > 0) vector.set(term, weight);
    });

    return { id: doc.id, vector };
  });

  return { vectors, idf };
};

module.exports = {
  buildTfIdfVectors,
  resolveTfIdfOptions,
};
