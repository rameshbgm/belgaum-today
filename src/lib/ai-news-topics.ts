const latinAiTerms = /\b(ai|genai|artificial intelligence|machine learning|large language models?|llms?|chatgpt|openai|deepmind|anthropic|deepseek|qwen|claude|gemini|copilot|intelig[eê]ncia artificial|intelligence artificielle|künstliche intelligenz|intelligenza artificiale|kecerdasan buatan)\b/i;
const otherAiTerms = /人工智能|人工智慧|人工知能|机器学习|機器學習|機械学習|인공\s*지능|कृत्रिम\s*बुद्धि|ए[.\s]*आई|आर्टिफिशियल\s+इंटेलिजेंस|ಕೃತಕ\s*ಬುದ್ಧಿಮತ್ತೆ|செயற்கை\s*நுண்ணறிவு|কৃত্রিম\s*বুদ্ধিমত্তা|ذكاء\s+(?:ال)?اصطناعي|искусственн[а-яё]+\s+интеллект/i;

export function isAiNews(title: string, description = ''): boolean {
    const text = `${title} ${description}`.normalize('NFKC');
    return latinAiTerms.test(text) || otherAiTerms.test(text);
}

export function isAiLab(domain: string): boolean {
    return /^(openai\.com|deepmind\.google|anthropic\.com|mistral\.ai|huggingface\.co|deepseek\.com)$/.test(domain);
}
