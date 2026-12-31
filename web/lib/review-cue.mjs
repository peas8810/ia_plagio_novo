export function reviewCue(a, b, locale) {
  const words = s => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const left = words(a), right = words(b);
  const differs = re => left.filter(w=>re.test(w)).join(' ') !== right.filter(w=>re.test(w)).join(' ');
  const numeric = differs(/\p{N}/u);
  const negative = differs(/^(não|nao|nunca|jamais|nenhum|nenhuma|sem|not|never|without|neither|nor|sin|ningún|ninguna|ninguno)$/u);
  if (!numeric && !negative) return '';
  const [prefix, numbers, negation, both, suffix] = locale.startsWith('en')
    ? ['Check ', 'numbers', 'negation', 'numbers and negation', ' in the original passages.']
    : locale.startsWith('es')
    ? ['Revise ', 'las cifras', 'la negación', 'las cifras y la negación', ' en los fragmentos originales.']
    : ['Confira ', 'os números', 'a negação', 'os números e a negação', ' nos trechos originais.'];
  return prefix + (numeric && negative ? both : numeric ? numbers : negation) + suffix;
}
