/* Roda fora da tela (Web Worker): baixa a lista M3U do servidor e monta o catálogo no mesmo formato
   que o app recebe do aparelho (dados/catalogo.json). Os episódios ficam à parte, por série. */
'use strict';

const EPISODIO = /^(.*?)[\s._:|-]*\b(?:S|T)\s?(\d{1,2})\s*[._-]?\s*EP?\s?(\d{1,4})\b[\s._:|-]*(.*)$/i;
const VIDEO = /^(https?:\/\/[^/]+)\/(live|movie|series)\/[^/]+\/[^/]+\/(\d+)\.(\w+)$/i;

/** Número curto e sempre igual para o mesmo texto (o mesmo de dados.js). */
function marca(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const atributo = (l, nome) => { const m = l.match(new RegExp('\\s' + nome + '="([^"]*)"', 'i')); return m ? m[1].trim() : ''; };

function leitor() {
  const c = { canais: [], gruposCanais: [], filmes: [], gruposFilmes: [], series: [], gruposSeries: [] };
  const eps = Object.create(null), series = new Map(), base = { v: '' };
  const nomes = { canal: c.gruposCanais, filme: c.gruposFilmes, serie: c.gruposSeries };
  const indices = { canal: new Map(), filme: new Map(), serie: new Map() };
  const grupo = (tipo, g) => {
    let i = indices[tipo].get(g);
    if (i === undefined) { i = nomes[tipo].length; nomes[tipo].push(g); indices[tipo].set(g, i); }
    return i;
  };
  let info = '', total = 0;

  function linha(l) {
    if (!l) return;
    if (l.startsWith('#EXTINF')) { info = l; return; }
    if (l[0] === '#' || !info) return;
    const inf = info;
    info = '';
    const fim = inf.indexOf(',', inf.lastIndexOf('"') + 1);
    const nome = atributo(inf, 'tvg-name') || (fim > 0 ? inf.slice(fim + 1).trim() : '') || 'Sem nome';
    const logo = /^https?:\/\//i.test(atributo(inf, 'tvg-logo')) ? atributo(inf, 'tvg-logo') : '';
    const g = atributo(inf, 'group-title') || 'Outros';
    const v = l.match(VIDEO);
    total++;
    if (v && !base.v) base.v = v[1];
    const pasta = v ? v[2].toLowerCase() : 'live';
    if (pasta === 'movie') {
      c.filmes.push([grupo('filme', g), nome, logo, v[3], v[4], '', +v[3]]);
    } else if (pasta === 'series') {
      const m = nome.match(EPISODIO), serie = (m && m[1].trim()) || nome;
      const gi = grupo('serie', g), k = gi + '|' + serie;
      let s = series.get(k);
      if (!s) {
        s = [gi, serie, logo, 'h' + marca(g + '|' + serie), '', '', +v[3]];
        series.set(k, s);
        c.series.push(s);
        eps[s[3]] = [];
      } else if (+v[3] > s[6]) s[6] = +v[3];
      if (!s[2] && logo) s[2] = logo;
      // [temporada, episódio, título, id, extensão, imagem (vazia quando é a mesma da série)]
      eps[s[3]].push([m ? +m[2] : 1, m ? +m[3] : eps[s[3]].length + 1, nome, v[3], v[4], logo === s[2] ? '' : logo]);
    } else {
      c.canais.push(v ? [grupo('canal', g), nome, logo, v[3], v[4], ''] : [grupo('canal', g), nome, logo, '', '', l]);
    }
  }

  function pronto() {
    for (const k in eps) eps[k].sort((a, b) => (a[0] === 0) - (b[0] === 0) || a[0] - b[0] || a[1] - b[1]);
    return { c, eps, base: base.v, total };
  }
  return { linha, pronto };
}

/** Lê o texto aos pedaços, sem guardar a lista inteira na memória. */
/** O servidor às vezes responde 404 por alguns minutos e depois volta: tenta de novo, esperando mais a cada vez. */
async function pega(url) {
  let erro;
  for (let i = 0; i < 7; i++) {
    if (i) await new Promise(ok => setTimeout(ok, 2000 * i));
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) return r;
      erro = Error('O servidor da lista respondeu ' + r.status);
      if (r.status === 401) break;   // usuário ou senha recusados: não adianta insistir
    } catch (e) { erro = Error('Sem resposta do servidor da lista'); }
  }
  throw erro;
}

async function baixa(url, avisa) {
  const r = await pega(url);
  const L = leitor(), ler = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = '', lidos = 0, quando = 0;
  for (;;) {
    const { done, value } = await ler.read();
    if (done) break;
    lidos += value.length;
    const partes = (resto + value).split('\n');
    resto = partes.pop();
    for (const p of partes) L.linha(p.trim());
    if (avisa && Date.now() - quando > 250) { quando = Date.now(); avisa(lidos); }
  }
  L.linha(resto.trim());
  const feito = L.pronto();
  if (!feito.total) throw Error('A lista veio vazia: confira se ela ainda está ativa');
  return feito;
}

if (typeof module !== 'undefined') module.exports = { leitor, baixa };
else onmessage = async ({ data }) => {
  try {
    const f = await baixa(data.url, lidos => postMessage({ lidos }));
    // Em texto: passar e guardar texto é muito mais leve para a tela (e para o Safari) do que milhares de objetos.
    const eps = {};
    for (const k in f.eps) eps[k] = JSON.stringify(f.eps[k]);
    postMessage({ pronto: { v: 2, c: JSON.stringify(f.c), eps, base: f.base, total: f.total } });
  }
  catch (e) { postMessage({ erro: String(e && e.message || e) }); }
};
