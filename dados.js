/* Traz para as telas o que está no banco do Europlay: a lista, os favoritos e onde a pessoa parou.
   Nada é baixado nem alterado aqui: quem lê e grava é a parte Android (Dados.java). */
const Dados = (() => {
'use strict';

const ADULTO = /adult|\bxxx\b|\+\s?18|18\s?\+|er[oó]tic|porn/i;
const EPISODIO = /^(.*?)[\s._:|-]*\b(?:S|T)\s?(\d{1,2})\s*[._-]?\s*EP?\s?(\d{1,4})\b[\s._:|-]*(.*)$/i;

/** Número curto e sempre igual para o mesmo texto: serve de id quando a lista não traz um. */
function marca(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 'm' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const simples = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const grupoLimpo = g => g.replace(/^\s*(filmes?|s[eé]ries?|canais|canal|vod)\s*[|:•–-]+\s*/i, '').trim() || g.trim();

function limpaNome(cru) {
  let nome = cru, ano = '', audio = '';
  const a = nome.match(/\s*[[(]((?:19|20)\d{2})[\])]|\s+-\s+((?:19|20)\d{2})\s*$/);
  if (a && a.index > 0) { ano = +(a[1] || a[2]); nome = nome.replace(a[0], ''); }
  const l = nome.match(/\s*[[(](?:L|LEG|legendado)[\])]/i);
  if (l) { audio = 'Legendado'; nome = nome.replace(l[0], ''); }
  return { nome: nome.replace(/\s{2,}/g, ' ').trim() || cru, ano, audio };
}

/** `nome` é o nome do jeito que está no banco (é por ele que o app acha o título); `titulo` é o que aparece.
    A limpeza do nome só acontece quando o título é mostrado: listas têm dezenas de milhares. */
class Titulo {
  constructor(tipo, id, grupo, adulto, l) {
    this.tipo = tipo; this.id = id; this.grupo = grupo; this.adulto = adulto;
    this.nome = l[1]; this.img = /^https?:\/\//i.test(l[2]) ? l[2] : '';
    this.num = l[3]; this.ext = l[4]; this.url = l[5];
    this.quando = +l[6] || 0; this.nota = +l[7] || 0;   // quando entrou na lista e a nota, se o servidor manda
    this.det = null;
  }
  get limpo() { return this._l || (this._l = this.tipo === 'canal' ? { nome: this.nome, ano: '', audio: '' } : limpaNome(this.nome)); }
  get titulo() { return this.limpo.nome; }
  get ano() { return this.limpo.ano || (this.det && (this.det.data.match(/(19|20)\d{2}/) || [])[0]) || ''; }
  get audio() { return this.limpo.audio; }
  get busca() { return this._b || (this._b = simples(this.nome)); }
}

/** Lista inteira: todos os títulos, por id, por nome do banco e por grupo. */
function monta(j) {
  const r = { T: [], porId: Object.create(null), porNome: {}, grupos: {} };
  for (const [tipo, itens, nomes] of [['canal', j.canais, j.gruposCanais], ['filme', j.filmes, j.gruposFilmes], ['serie', j.series, j.gruposSeries]]) {
    const limpos = nomes.map(grupoLimpo), adultos = nomes.map(n => ADULTO.test(n));
    const porGrupo = nomes.map(() => []), porNome = r.porNome[tipo] = new Map();
    for (const l of itens) {
      const base = l[3] ? tipo[0] + l[3] : marca(tipo + '|' + nomes[l[0]] + '|' + l[1]);
      let id = base;
      for (let n = 2; r.porId[id]; n++) id = base + '_' + n;
      const t = new Titulo(tipo, id, limpos[l[0]], adultos[l[0]], l);
      r.T.push(t); r.porId[id] = t; porGrupo[l[0]].push(t);
      if (!porNome.has(t.nome)) porNome.set(t.nome, t);
    }
    const g = r.grupos[tipo] = new Map();
    porGrupo.forEach((l, i) => { if (l.length) g.set(limpos[i], (g.get(limpos[i]) || []).concat(l)); });
  }
  return r;
}

async function abre() {
  const r = await fetch('dados/catalogo.json', { cache: 'no-store' });
  if (!r.ok) throw Error('sem lista');
  return monta(await r.json());
}

// ------------------------------------------------------------------ detalhes: sinopse, capa larga e episódios
const esperas = {};
/** Pergunta uma vez por título; `denovo` atualiza (depois de assistir, muda onde parou). Devolve null se falhar. */
function detalhe(t, denovo) {
  if (t.det && !denovo) return Promise.resolve(t.det);
  if (esperas[t.id]) return esperas[t.id].p;
  const e = esperas[t.id] = {};
  e.p = new Promise(ok => { e.ok = ok; });
  e.fim = setTimeout(() => chegou({ chave: t.id, d: null }), 50000);
  e.t = t;
  Aparelho.detalhe(t.id, t.tipo, t.num, t.nome);
  return e.p;
}
function chegou({ chave, d }) {
  const e = esperas[chave];
  if (!e) return;
  delete esperas[chave];
  clearTimeout(e.fim);
  if (d) {
    for (const k of ['fundo', 'sinopse', 'elenco', 'direcao', 'genero', 'data', 'trailer', 'tmdb', 'idade']) d[k] = d[k] || '';
    if (e.t.tipo === 'serie') {
      d.episodios = d.episodios || [];
      for (const x of d.episodios) {
        const m = (x.t || '').match(EPISODIO);
        x.nome = (m ? m[4].trim() : x.t) || 'Episódio ' + x.num;
      }
    }
    e.t.det = d;
  }
  e.ok(d || null);
}

// ------------------------------------------------------------------ fileira fixa de clássicos
/** Filmes que marcaram época e foram sucesso de bilheteria, na ordem em que aparecem.
    Cada um é achado pelo nome (sem acento, sem [L], 4K e afins); se a lista não tiver, ele só fica de fora. */
const CLASSICOS = [
  /^rambo: programado para matar$/, /^o justiceiro( \(2004\))?$/, /^a saga crepusculo: crepusculo$/, /^transformers$/, /^armageddon$/,
  /^titanic$/, /^o exterminador do futuro( \(1984\))?$/, /^rocky: um lutador$/, /^de volta para o futuro$/, /^matrix$/,
  /^o poderoso chefao$/, /^indiana jones e os cacadores da arca perdida$/, /^tubarao( \(1975\))?$/, /^homem-aranha$/,
  /^piratas do caribe: a maldicao do perola negra$/, /^harry potter e a pedra filosofal$/, /^o senhor dos aneis: a sociedade do anel$/,
  /^duro de matar( \(1988\))?$/, /^maquina mortifera$/, /^esqueceram de mim( 1)?$/, /^velozes e furiosos$/, /^top gun - ases indomaveis$/,
  /^avatar( \(2009\))?$/, /^gladiador$/, /^forrest gump\b/, /^o rei leao$/, /^vingadores: ultimato$/, /^batman: o cavaleiro das trevas$/,
  /^independence day$/, /^mib[ :-]+homens de preto$/, /^shrek$/, /^procurando nemo$/, /^jogos vorazes$/, /^o maskara$/, /^karate kid$/,
  /^os goonies$/, /^uma linda mulher$/, /^o sexto sentido$/, /^coracao valente$/, /^a mumia$/, /^king kong$/, /^velocidade maxima$/,
  /^o resgate do soldado ryan$/, /^carros$/,
];
const MARCAS_DE_COPIA = /\[[^\]]*\]|\(4k\)|\b4k\b|\bleg\b|\bdublado\b/g;
/** Para cada clássico, a melhor cópia: dublada, sem 4K (mais leve), com capa e nunca gravada no cinema. */
function classicos(filmes) {
  const base = t => t._c !== undefined ? t._c : (t._c = t.busca.replace(MARCAS_DE_COPIA, ' ').replace(/\s+/g, ' ').trim());
  const custo = t => (/\[cam\]/.test(t.busca) ? 9 : 0) + (/\[l\]|\bleg\b/.test(t.busca) ? 3 : 0) + (/4k/.test(t.busca) ? 1 : 0) + (t.img ? 0 : 4);
  const achados = CLASSICOS.map(() => null), algum = new RegExp(CLASSICOS.map(r => '(?:' + r.source + ')').join('|'));
  for (const t of filmes) {
    if (!algum.test(t.busca.replace(MARCAS_DE_COPIA, ' ').replace(/\s+/g, ' ').trim())) continue;   // a maioria sai aqui, de uma vez
    const b = base(t);
    for (let i = 0; i < CLASSICOS.length; i++)
      if (CLASSICOS[i].test(b) && (!achados[i] || custo(t) < custo(achados[i]))) achados[i] = t;
  }
  return [...new Set(achados.filter(Boolean))];
}

/** Imagem do TMDB no tamanho de onde vai aparecer: o servidor manda muitas em 1280px, pesadas demais para a TV. */
const tam = (u, w) => !u ? '' : u.replace(/^(https?:\/\/image\.tmdb\.org\/t\/p\/)(?:w(\d+)|original)\//, (m, a, n) => n && +n <= w ? m : a + 'w' + w + '/');

return { monta, abre, detalhe, chegou, simples, classicos, tam };
})();
