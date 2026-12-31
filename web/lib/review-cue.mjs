export function reviewCue(a, b, locale) {
  const words = s => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const left = words(a), right = words(b);
  const differs = re => left.filter(w=>re.test(w)).join(' ') !== right.filter(w=>re.test(w)).join(' ');
  const numeric = differs(/\p{N}/u);
  const negative = differs(/^(não|nao|nunca|jamais|nenhum|nenhuma|sem|not|never|without|neither|nor|sin|ningún|ninguna|ninguno)$/u);
  // Require opposing directions on separate sides. Mixed trends are ambiguous.
  const trend = tokens => {
    const up = tokens.some(t => /^(aumentou|aumentaram|aumentó|aumentaron|subiu|subió|increased|rose|higher|maior|mayor)$/.test(t));
    const down = tokens.some(t => /^(diminuiu|diminuíram|disminuyó|disminuyeron|reduziu|caiu|cayó|decreased|fell|lower|menor)$/.test(t));
    return Number(up) - Number(down);
  };
  const opposite = trend(left) * trend(right) === -1;
  const operators = s => (s.normalize('NFKC').match(/[+−-]|[<>]=?|[≤≥]/gu) || []).join(' ').replaceAll('−','-').replaceAll('<=','≤').replaceAll('>=','≥');
  const numericContext = s => s.normalize('NFKC').match(/(?:[<>]=?|[≤≥+−-])\s*\d/gu)?.join(' ') || '';
  const signs = operators(numericContext(a)) !== operators(numericContext(b));
  if (!negative && (opposite || signs)) {
    return locale.startsWith('en')
      ? 'Check the direction of change, signs and values in the original passages.'
      : locale.startsWith('es')
      ? 'Revise el sentido del cambio, los signos y los valores en los fragmentos originales.'
      : 'Confira o sentido da variação, os sinais e os valores nos trechos originais.';
  }
  if (!numeric && !negative) return '';
  const [prefix, numbers, negation, both, suffix] = locale.startsWith('en')
    ? ['Check ', 'numbers', 'negation', 'numbers and negation', ' in the original passages.']
    : locale.startsWith('es')
    ? ['Revise ', 'las cifras', 'la negación', 'las cifras y la negación', ' en los fragmentos originales.']
    : ['Confira ', 'os números', 'a negação', 'os números e a negação', ' nos trechos originais.'];
  return prefix + (numeric && negative ? both : numeric ? numbers : negation) + suffix;
}

