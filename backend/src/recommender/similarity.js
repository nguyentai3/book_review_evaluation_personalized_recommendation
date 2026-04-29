
const cosineSimilarity = (vectorA, vectorB) => {
  if (!vectorA || !vectorB) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  vectorA.forEach((value, term) => {
    normA += value * value;
    const otherValue = vectorB.get(term);
    if (otherValue) dotProduct += value * otherValue;
  });

  vectorB.forEach((value) => {
    normB += value * value;
  });

  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

module.exports = {
  cosineSimilarity,
};
