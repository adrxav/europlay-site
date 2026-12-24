/* Europlay: início, séries, filmes, canais ao vivo, busca, página do título, minha lista e ajustes.
   Os títulos vêm do banco do app (dados.js); o vídeo abre no player do Android.
   Feito para o controle remoto: o foco fica parado à esquerda e a fileira anda. No toque, tudo rola normalmente. */
(() => {
'use strict';

history.scrollRestoration = 'manual';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tela = $('#tela'), corpo = document.body;
const conta = JSON.parse(Aparelho.conta());
let T = [], porId = {}, porNome = {}, grupos = { canal: new Map(), filme: new Map(), serie: new Map() };
let falhou = false, adulto = false;   // adulto: aba Adulto liberada com a senha em Ajustes (fica guardado no perfil)
/** Nas listas, buscas e fileiras o conteúdo adulto nunca entra: ele fica só na aba Adulto. */
const limpo = t => !t.adulto;
/** Abrir um título ou grupo adulto direto só vale com a aba liberada. */
const aparece = t => !t.adulto || adulto;
const doTipo = q => [...grupos[q]].filter(([, l]) => limpo(l[0]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const deitado = () => innerWidth >= 700 && innerWidth > innerHeight;

/** Setas do controle (ou teclado) ou dedo: muda o que cresce, o que rola e onde fica o foco. */
let teclas = false;
function modo(v) {
  if (teclas === v) return;
  teclas = v;
  corpo.classList.toggle('teclas', v);
  if (!v) apaga();
}

// ------------------------------------------------------------------ o que é de cada pessoa
/** Favoritos e onde parou ficam no banco do app. Aqui só ficam a ordem em que foram mexidos, o "Gostei" e os ajustes. */
const guardado = {
  chave: k => 'ep_' + (conta.idPerfil || '') + '_' + k,
  le(k) { try { return JSON.parse(localStorage.getItem(this.chave(k))) || {}; } catch (e) { return {}; } },
  grava(k, v) { try { localStorage.setItem(this.chave(k), JSON.stringify(v)); } catch (e) { /* sem espaço: segue sem guardar */ } },
  agora(k, id) { const o = this.le(k); o[id] = Date.now(); this.grava(k, o); },
};
let lista = {}, visto = {}, canais = {}, canaisFav = {};
function usaMarcas(j) {
  const quando = guardado.le('ordem'), acha = (q, nome) => { const t = porNome[q] && porNome[q].get(nome); return t && t.id; };
  lista = {}; visto = {}; canais = {}; canaisFav = {};
  const poe = (onde, id, v) => { if (id) onde[id] = v; };
  for (const [q, l] of [['filme', j.filmeFav], ['serie', j.serieFav]]) for (const n of l) { const id = acha(q, n); poe(lista, id, { em: quando['l' + id] || 0 }); }
  for (const n of j.canalFav) poe(canaisFav, acha('canal', n), { em: 0 });
  for (const [n, em] of j.canalVisto) poe(canais, acha('canal', n), { em });
  for (const [n, seg, pro] of j.filmeVisto) { const id = acha('filme', n); poe(visto, id, { seg, pro, em: quando['v' + id] || 0 }); }
  for (const [n, s, e] of j.serieVista) { const id = acha('serie', n); poe(visto, id, { s, e, em: quando['v' + id] || 0 }); }
}
const recentes = o => Object.keys(o).sort((a, b) => o[b].em - o[a].em).map(id => porId[id]).filter(limpo);

// ------------------------------------------------------------------ peças
const linha = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ic = {
  play: '<svg class="cheio" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.500v17L20.500 12z"/></svg>',
  mais: linha('M12 4v16M4 12h16'),
  espaco: linha('M4 10v4h16v-4'),
  apaga: linha('M9 5h11v14H9l-6-7zM12 9l5 6M17 9l-5 6'),
  feito: linha('m4 12.500 5.500 5.500L20 6.500'),
  volta: linha('M20 12H5m6-7-7 7 7 7'),
  gosto: linha('M7 10.500 11 3c1.800 0 2.800 1.400 2.400 3.200L12.800 9.500H20L18 20H7zM7 10.500H3.500V20H7'),
  amei: linha('M12 20 4 12.200C1.500 9.500 3.300 5 7 5c2.200 0 3.800 1.200 5 3 1.200-1.800 2.800-3 5-3 3.700 0 5.500 4.500 3 7.200z'),
  manda: linha('M21 3 10 14M21 3l-7 18-4-7-7-4z'),
  filme: linha('M3 5h18v14H3zM10 9v6l5-3z'),
  info: linha('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7v.500'),
  inicio: linha('M5 5v5h5M5.500 10A7.500 7.500 0 1 1 4.500 13.500'),
  episodios: linha('M3 9h14v11H3zM6 5h15v11'),
  parecidos: linha('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'),
  fala: linha('M3 5h18v12h-9l-5 4v-4H3zM7 10h4M14 10h3M7 13h7'),
  tira: linha('m5 5 14 14M19 5 5 19'),
  seta: linha('m9 5 7 7-7 7'),
  xis: linha('M6 6l12 12M18 6 6 18'),
  cheia: linha('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'),
  som: linha('M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'),
  mudo: linha('M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5'),
  estrela: '<svg class="cheio estrela" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 7 7 .600-5.300 4.700L18.300 22 12 17.700 5.700 22l1.600-7.700L2 9.600 9 9z"/></svg>',
};
/** Letras da maior palavra: o CSS usa para o título nunca quebrar no meio nem vazar. */
const maior = s => `style="--n:${Math.max(6, Math.ceil(s.length / 3.5), ...s.split(/[\s-]+/).map(p => p.length))}"`;
const minutos = s => s < 3600 ? Math.max(1, Math.round(s / 60)) + 'min' : Math.floor(s / 3600) + 'h' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + 'min';
const quantos = (n, um, varios) => n.toLocaleString('pt-BR') + ' ' + (n === 1 ? um : varios);
const temporadas = d => new Set(d.episodios.map(e => e.temp).filter(Boolean)).size;
const genero = t => t.det && t.det.genero ? t.det.genero.split(/\s*[,/|]\s*/).slice(0, 2).join(' e ') : t.grupo;
/** "Filme • Animação • 2010 • 1h42min" e a classificação do jeito que o servidor manda. */
function dados(t, comTipo) {
  const d = t.det || {};
  const l = [comTipo && (t.tipo === 'serie' ? 'Série' : 'Filme'), !comTipo && t.ano, genero(t), comTipo && t.ano,
    d.episodios && d.episodios.length ? quantos(temporadas(d) || 1, 'temporada', 'temporadas') : d.dur ? minutos(d.dur) : ''].filter(Boolean);
  const idade = /^\d{1,2}$/.test(d.idade || '') && +d.idade ? +d.idade : /^(L|livre)$/i.test(d.idade || '') ? 'L' : '';
  return l.map(esc).join(' <i>•</i> ') + (idade ? ` <i>•</i> <span class="idade a${idade}">${idade}</span>` : '');
}
const selos = t => { const d = t.det || {}; return [d.alt >= 2000 ? '4K' : d.alt >= 700 ? 'HD' : '', d.canais >= 6 ? '5.1' : ''].filter(Boolean).map(s => `<span class="tec">${s}</span>`).join(''); };
/** Imagem larga do servidor. Sem ela, o cartaz em pé vai inteiro, sobre ele mesmo desfocado. */
const tam = Dados.tam;
/** w: largura da imagem larga (1280 no banner e na página do título, 780 nos cartões). O fundo desfocado vem de uma bem pequena. */
const foto = (t, extra = '', w = 1280) => t.det && t.det.fundo ? `<img class="larga" data-de="${t.id}" src="${esc(tam(t.det.fundo, w))}" alt="" decoding="async" ${extra}>`
  : t.img ? `<img class="fundo" src="${esc(tam(t.img, 342))}" alt="" decoding="async" ${extra}><img class="em-pe" src="${esc(tam(t.img, w > 780 ? 500 : 342))}" alt="" decoding="async" ${extra}>` : '';
const cartaz = t => t.tipo === 'canal' ? canal(t) : `<a class="cartaz da-lista ${t.img ? '' : 'sem-foto'}" href="#/titulo/${t.id}" aria-label="${esc(t.titulo)}">
  ${t.img ? `<img src="${esc(tam(t.img, 342))}" alt="" loading="lazy" decoding="async">` : ''}<b class="forte" ${maior(t.titulo)}>${esc(t.titulo)}</b></a>`;
const canal = t => `<a class="canal ${t.img ? '' : 'sem-foto'}" href="#/aovivo" data-toca="${t.id}"><span class="quadro">${t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy">` : ''}<b class="forte" ${maior(t.titulo)}>${esc(t.titulo)}</b>${canaisFav[t.id] ? ic.estrela : ''}</span><span class="nome">${esc(t.titulo)}</span></a>`;

const sigla = e => `T${e.temp} E${e.num}`;
/** Episódio em que a pessoa parou: o certo, se os episódios já chegaram, ou só a posição dele. */
const paradaEm = t => {
  const v = visto[t.id], l = t.det && t.det.episodios;
  return v && l && l.find(e => e.s === v.s && e.e === v.e);
};
const siglaDaParada = t => { const e = paradaEm(t), v = visto[t.id]; return e ? sigla(e) : `T${v.s + 1} E${v.e + 1}`; };
const andamento = t => { const v = visto[t.id]; if (!v) return 0; const e = t.tipo === 'serie' ? paradaEm(t) : v; return Math.min(100, e && e.pro || 0); };
/** "29min restantes": pela duração, ou pela conta entre onde parou e a porcentagem. */
function resta(t) {
  const v = visto[t.id], e = t.tipo === 'serie' ? paradaEm(t) : null;
  const seg = t.tipo === 'serie' ? e && e.pos : v.seg, pro = andamento(t), dur = e ? e.dur : t.det && t.det.dur;
  const s = !seg ? 0 : dur > seg ? dur - seg : pro ? seg * (100 - pro) / pro : 0;
  if (!s) return '';
  const m = minutos(s);
  return m + (m === '1min' ? ' restante' : ' restantes');
}
const barrinha = p => p ? `<span class="progresso"><i style="width:${p}%"></i></span>` : '';

/** Item de fileira: cartaz em pé que vira cartão largo quando recebe o foco do controle. */
const item = (t, segue) => `<a class="item ${t.img ? '' : 'sem-foto'}" data-id="${t.id}" href="#/titulo/${t.id}" ${segue ? `data-toca="${t.id}"` : ''} aria-label="${segue ? 'Continuar ' : ''}${esc(t.titulo)}"><span class="quadro">
  ${t.img ? `<img class="pe" src="${esc(tam(t.img, 342))}" alt="" loading="lazy" decoding="async">` : ''}<span class="cena"></span><b class="forte" ${maior(t.titulo)}>${esc(t.titulo)}</b>${segue ? barrinha(andamento(t)) : ''}</span>${segue ? `<small>${esc(segue)}</small>` : ''}</a>`;
const verTudo = href => `<a class="item tudo" href="${href}"><span class="quadro"><strong>Ver tudo</strong></span></a>`;
const fileira = (nome, itens, tudo) => itens.length ? `<section class="fileira" data-zona data-f="${esc(nome)}"><h2>${esc(nome)}</h2><div class="trilho">${itens.join('')}${tudo ? verTudo(tudo) : ''}</div><div class="info"></div></section>` : '';

/** Põe os itens aos poucos, conforme a tela rola: listas têm milhares. Na volta, põe de uma vez o que já estava à mostra. */
let olho;
const mostrados = {};
function aosPoucos(alvo, itens, desenha, passo) {
  if (olho) olho.disconnect();
  const chave = atual;
  let n = 0;
  const mais = ate => { alvo.insertAdjacentHTML('beforeend', itens.slice(n, ate).map(desenha).join('')); n = Math.min(ate, itens.length); mostrados[chave] = n; };
  mais(Math.max(passo, volteiAgora && mostrados[chave] || 0));
  if (n >= itens.length) return;
  const fim = document.createElement('div');
  alvo.after(fim);
  olho = new IntersectionObserver(e => {
    if (!e[0].isIntersecting) return;
    mais(n + passo);
    olho.unobserve(fim);
    if (n < itens.length) olho.observe(fim); else fim.remove();
  }, { rootMargin: '900px' });
  olho.observe(fim);
}

let some;
function aviso(texto, fica) {
  const a = $('#aviso');
  a.textContent = texto;
  a.hidden = !texto;
  clearTimeout(some);
  if (!fica) some = setTimeout(() => { a.hidden = true; }, 2600);
}

// ------------------------------------------------------------------ lançamentos e em alta
/** Sai do que o servidor informa: quando o título entrou na lista, o ano e a nota. Ele não informa quantas pessoas viram. */
const achadas = {};
function escolhas(tipos) {
  const chave = tipos.join() + '|' + T.length;   // a lista atualizada pelo servidor muda a conta
  if (achadas[chave]) return achadas[chave];
  const ano = new Date().getFullYear(), l = T.filter(t => t.img && !t.adulto && tipos.includes(t.tipo));
  const datas = Float64Array.from(l, t => t.quando).sort(), corte = datas[Math.max(0, datas.length - 500)] || 0;
  let novos = corte ? l.filter(t => t.quando >= corte).sort((a, b) => b.quando - a.quando).slice(0, 500)
    : l.filter(t => t.nome.includes(ano) || t.nome.includes(ano - 1)).slice(0, 500);
  const ja = new Set();   // a mesma obra costuma vir dublada, legendada e em 4K
  novos = novos.filter(t => { const n = Dados.simples(t.titulo).replace(/\b(4k|hd|fhd|uhd|dublado|legendado)\b/g, '').trim(); return !ja.has(n) && ja.add(n); });
  const lanc = novos.filter(t => +t.ano >= ano - 1), semAno = novos.filter(t => !t.ano);
  // Lançamentos: os mesmos das categorias "Lançamentos" do servidor, que ele troca todo dia.
  // Os mais novos na lista primeiro; sem categoria assim no servidor, vale a conta por ano e data.
  const doServidor = [], visto2 = new Set();
  for (const q of tipos) for (const [nome, g] of grupos[q] || []) {
    if (!/lan.{0,3}amento|estreia/.test(Dados.simples(nome))) continue;   // o servidor manda "LANÇAMENTOS" com o Ç quebrado
    for (const t of g) {
      if (!t.img || t.adulto) continue;
      const n = Dados.simples(t.titulo).replace(/\b(4k|hd|fhd|uhd|dublado|legendado)\b/g, '').trim();
      if (!visto2.has(n)) { visto2.add(n); doServidor.push(t); }
    }
  }
  doServidor.sort((a, b) => (b.quando || 0) - (a.quando || 0));
  const lancamentos = (doServidor.length ? doServidor : lanc.length >= 6 ? lanc : lanc.concat(semAno)).slice(0, 40);
  const alta = novos.filter(t => t.nota >= 6 && t.nota < 9.7).sort((a, b) => b.nota - a.nota).slice(0, 24);
  return achadas[chave] = { novos: novos.slice(0, 24), lancamentos, alta };
}

// ------------------------------------------------------------------ início, séries e filmes
let gira, mexeu = 0;
const PAGINAS = { '': ['filme', 'serie'], filmes: ['filme'], series: ['serie'] };

function semTitulos() {
  if (falhou || !T.length) return `<main class="pagina lista"><div class="vazio"><h2>${falhou ? 'Não consegui abrir sua lista' : 'Sua lista está vazia'}</h2>
    <p>Atualize para buscar os canais, filmes e séries de novo.</p>${typeof falhou === 'string' ? `<p class="motivo">Detalhe: ${esc(falhou)}</p>` : ''}
    <div class="acoes"><button class="bt cor" data-abre="recarrega">Atualizar lista</button><button class="bt" data-abre="troca">Trocar de lista</button></div></div></main>`;
  return `<main class="pagina lista"><div class="vazio"><h2>Sua lista só tem canais</h2><p>Não encontrei filmes nem séries nela.</p><a class="bt cor" href="#/aovivo">Ver os canais</a></div></main>`;
}

/** Achados uma vez só: a procura passa por todos os filmes da lista. */
let jaClassicos = null;
const classicosDaLista = () => jaClassicos || (jaClassicos = Dados.classicos(T.filter(t => t.tipo === 'filme' && limpo(t))));

function inicio(pagina) {
  const tipos = PAGINAS[pagina];
  document.title = pagina === 'filmes' ? 'Filmes | Europlay' : pagina === 'series' ? 'Séries | Europlay' : 'Europlay';
  const todas = tipos.flatMap(q => [...grupos[q]].map(([nome, l], i) => ({ q, nome, l, i }))).filter(g => limpo(g.l[0]));
  if (!todas.length) {
    tela.innerHTML = pagina && T.length ? `<main class="pagina lista"><div class="vazio"><h2>Nada por aqui</h2><p>Sua lista não tem ${pagina === 'filmes' ? 'filmes' : 'séries'}.</p></div></main>` : semTitulos();
    return;
  }
  const { novos, lancamentos, alta } = escolhas(tipos), vale = t => tipos.includes(t.tipo);
  // Banners: um lançamento, um em alta, e assim por diante, sem repetir.
  const banners = [];
  for (let i = 0; i < 8 && banners.length < 7; i++) for (const t of [lancamentos[i], alta[i]]) if (t && !banners.includes(t) && banners.length < 7) banners.push(t);
  if (!banners.length) banners.push(...novos.slice(0, 5));
  if (!banners.length) banners.push(...todas.map(g => g.l.find(t => t.img)).filter(Boolean).slice(0, 5));
  if (!banners.length) banners.push(todas[0].l[0]);
  const outros = novos.filter(t => !lancamentos.includes(t));

  tela.innerHTML = `<main class="pagina casa">
    <section class="banner" data-zona aria-label="Lançamentos e em alta"><div class="cenas"></div>
      <div class="texto"><h1 class="forte"></h1><p class="dados"></p>
        <div class="abre"><p class="sinopse"></p><div class="acoes"><a class="bt" data-assiste>${ic.play}<span></span></a><a class="bt" data-info>Mais informações</a><button class="bt" data-lista=""><span class="falta">${ic.mais}</span><span class="tem">${ic.feito}</span><span>Minha lista</span></button></div></div></div>
      <div class="etiquetas"></div></section>
    <div id="fixas">
    ${fileira('Continuar assistindo', recentes(visto).filter(vale).slice(0, 20).map(t => item(t, t.tipo === 'serie' ? siglaDaParada(t) : resta(t) || 'Continuar')))}
    ${tipos.includes('filme') ? fileira('Clássicos', classicosDaLista().filter(vale).map(t => item(t))) : ''}
    ${fileira('Lançamentos', lancamentos.map(t => item(t)))}
    ${fileira('Em alta', alta.map(t => item(t)))}
    ${fileira('Minha lista', recentes(lista).filter(vale).slice(0, 30).map(t => item(t)), '#/lista')}
    ${outros.length > 5 ? fileira('Adicionados há pouco', outros.map(t => item(t))) : ''}</div>
    <div id="fileiras"></div>
  </main>`;
  aosPoucos($('#fileiras'), todas, g => fileira(g.nome, g.l.slice(0, 18).map(t => item(t)), g.l.length > 18 && `#/grupo/${g.q}/${g.i}`), 6);
  poeBanners(banners, new Set(lancamentos), new Set(alta));
}

let trocaBanner = null;
const vitrine = [];
let ordemCena = 0;
function poeBanners(l, lanc, alta) {
  const area = $('.banner'), cenas = $('.cenas', area), h1 = $('h1', area), assiste = $('[data-assiste]', area);
  let vez = -1, desde = 0;
  const cena = t => {
    const d = document.createElement('div');
    d.className = 'cena';
    d.dataset.cena = t.id;
    d.dataset.n = ++ordemCena;
    d.innerHTML = !deitado() && t.img ? `<img class="pe-cheio" src="${esc(tam(t.img, 780))}" alt="">` : foto(t);
    // Sempre por baixo do vídeo do destaque (site): uma figura nova por cima deixava o trailer tocando escondido, só com o som.
    const video = $('.trailer-banner', cenas);
    if (video) cenas.insertBefore(d, video); else cenas.append(d);
    // Só aparece com a figura pronta; a de antes sai depois.
    const img = $('.larga,.em-pe,.pe-cheio', d), entra = () => {
      if (!d.isConnected || d.classList.contains('vez')) return;
      // Só as figuras de antes saem: uma mais nova que ainda está carregando fica (antes, as duas se apagavam e o destaque ficava preto).
      if ($$('.cena', cenas).some(o => +o.dataset.n > +d.dataset.n && o.classList.contains('vez'))) { d.remove(); return; }
      d.classList.add('vez');
      $$('.cena', cenas).forEach(o => { if (+o.dataset.n < +d.dataset.n) { o.classList.remove('vez'); setTimeout(() => o.remove(), 700); } });
      pinta(t);
    };
    if (!img || img.complete) requestAnimationFrame(entra); else { img.onload = entra; setTimeout(entra, 1500); }
  };
  const escreve = t => {
    const d = t.det || {};
    h1.textContent = t.titulo; h1.style.setProperty('--n', maior(t.titulo).match(/\d+/)[0]);
    $('.dados', area).innerHTML = dados(t, true);
    $('.sinopse', area).textContent = d.sinopse || '';
    assiste.href = '#/titulo/' + t.id; assiste.dataset.toca = t.id;
    $('span', assiste).textContent = visto[t.id] ? 'Continuar' : 'Assistir';
    $('[data-info]', area).href = '#/titulo/' + t.id;
    const ml = $('[data-lista]', area);
    ml.dataset.lista = t.id; ml.setAttribute('aria-pressed', !!lista[t.id]);
    $('.etiquetas', area).innerHTML = [lanc.has(t) ? 'Lançamento' : alta.has(t) ? 'Em alta' : 'Destaque da sua lista', t.nota ? 'Nota ' + t.nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '']
      .filter(Boolean).map((x, i) => `<span class="${i ? '' : 'cor'}">${x}</span>`).join('');
  };
  const pede = t => t.det ? Promise.resolve(t.det) : Dados.detalhe(t);
  /* Deitado (TV, PC): só entra no destaque quem tem figura larga de verdade. Cartaz em pé esticado
     e desfocado no fundo fica feio; esse título continua nas fileiras, só não vira destaque. */
  const larga = t => t.fundoOk !== undefined ? Promise.resolve(t.fundoOk) : pede(t).then(d => new Promise(ok => {
    if (!d || !d.fundo) return ok(t.fundoOk = false);
    const i = new Image();
    i.onload = () => ok(t.fundoOk = i.naturalWidth >= i.naturalHeight * 1.3);
    i.onerror = () => ok(t.fundoOk = false);
    i.src = tam(d.fundo, 300);   // só para saber o formato: a pequena basta e não pesa
  }));
  const mostra = (n, pulos = 0) => {
    vez = (n + l.length) % l.length;
    desde = Date.now();
    paraClipeBanner();
    const t = l[vez], tinha = !!t.det, pe = !deitado() && t.img;   // no celular em pé o cartaz já basta, sem esperar a figura larga
    const confere = !pe && pulos < l.length;
    if (!confere || t.fundoOk) { escreve(t); if (tinha || pe) cena(t); }
    else if (t.fundoOk === false) return mostra(vez + 1, pulos + 1);
    else escreve(t);   // o texto já aparece enquanto confere a figura
    // A sinopse e a figura larga só são pedidas para o banner que está à mostra e o que vem em seguida.
    (confere ? larga(t) : pede(t)).then(() => {
      const d = t.det;
      if (!area.isConnected || l[vez] !== t) return;
      if (confere && !t.fundoOk) return mostra(vez + 1, pulos + 1);
      if (!tinha || confere) { escreve(t); if (!pe && !$('.cena[data-cena="' + t.id + '"]', cenas)) cena(t); }
      clipeBanner(t, vez);
      if (d && d.fundo && !vitrine.some(v => v.f === d.fundo)) {
        vitrine.unshift({ t: t.titulo, f: d.fundo, c: t.img || '', g: [t.tipo === 'serie' ? 'Série' : 'Filme', genero(t), t.ano].filter(Boolean).join('  •  ') });
        Aparelho.vitrine(JSON.stringify(vitrine.slice(0, 6)));
      }
      const outro = l[(vez + 1) % l.length];
      if (outro !== t) setTimeout(() => { if (area.isConnected) (deitado() ? larga(outro) : pede(outro).then(x => { if (x && x.fundo) new Image().src = tam(x.fundo, 1280); })); }, 1500);
    });
  };
  /* No app, deitado: um destaque sim, outro não, toca trechos do próprio filme (ou série) atrás do texto,
     do mesmo jeito que o cartão em foco. Segura a troca por até 34 s; descer para as fileiras para o vídeo. */
  let relogioBanner, fimBanner;
  function paraClipeBanner() {
    clearTimeout(relogioBanner); clearTimeout(fimBanner);
    if (clipeItem === area) { paraClipe(); window.seguraBanner = false; }
  }
  function clipeBanner(t, n) {
    clearTimeout(relogioBanner);
    if (n % 2 || !deitado() || t.tipo === 'canal' || !querPrevia() || !window.Aparelho || !Aparelho.clipe || Aparelho.somPrevia) return;   // no site o destaque tem o próprio vídeo (web.js)
    relogioBanner = setTimeout(() => {
      if (!area.isConnected || l[vez] !== t || clipeItem || document.hidden || scrollY > innerHeight / 4) return;
      if (document.activeElement && document.activeElement.closest('.fileira')) return;
      const p = montaPedido(t);
      if (!p) return;
      const q = area.getBoundingClientRect(), r = devicePixelRatio || 1;
      clipeItem = area;
      window.seguraBanner = true;
      furo(q);
      corpo.classList.add('clipe');
      Aparelho.clipe(JSON.stringify({ tipo: t.tipo, dur: t.tipo === 'filme' && t.det && t.det.dur || 0, item: p.itens[p.i], x: Math.round(q.left * r), y: Math.round(q.top * r), w: Math.round(q.width * r), h: Math.round(q.height * r) }));
      fimBanner = setTimeout(() => { if (clipeItem === area) { paraClipe(); window.seguraBanner = false; desde = 0; } }, 34000);
    }, 1500);
  }
  trocaBanner = passo => { if (l.length > 1) mostra(vez + passo); };
  mostra(0);
  let x0 = null;
  area.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  // No celular em pé o cartão inteiro abre o título, como os cartazes das fileiras.
  area.addEventListener('click', e => { if (!deitado() && !e.target.closest('.acoes') && l[vez]) location.hash = '#/titulo/' + l[vez].id; });
  area.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - x0; if (Math.abs(d) > 50) trocaBanner(d < 0 ? 1 : -1); }, { passive: true });
  // Troca sozinho. Com o foco nos botões espera a pessoa ficar parada, para não trocar o título na hora de apertar.
  if (l.length > 1) gira = setInterval(() => {
    const agora = Date.now(), nosBotoes = area.contains(document.activeElement);
    if (!window.seguraBanner && !document.hidden && scrollY < innerHeight / 3 && agora - desde > 8000 && (!nosBotoes || agora - mexeu > 8000)) mostra(vez + 1);
  }, 1000);
}

/** Cor do fundo da página: a própria figura, bem pequena e desfocada, esticada. */
function pinta(t) {
  const onde = $('#tinta'), src = t.img || t.det && t.det.fundo;
  if (!src) return;
  const i = new Image();
  i.alt = '';
  i.onload = () => { onde.append(i); requestAnimationFrame(() => requestAnimationFrame(() => { i.className = 'vez'; })); $$('img', onde).forEach(o => { if (o !== i) { o.className = ''; setTimeout(() => o.remove(), 900); } }); };
  i.src = tam(src, 92);
}

// ------------------------------------------------------------------ fileira com foco
let pedido;
function apaga() {
  clearTimeout(pedido);
  paraClipe();
  $$('.viva').forEach(f => f.classList.remove('viva'));
  $$('.item.larga').forEach(i => i.classList.remove('larga'));
}
/** O item cresce, a fileira anda até ele ficar à esquerda e a página sobe até a fileira ficar no alto. */
function acende(i, jaLa) {
  const f = i.closest('.fileira'), trilho = $('.trilho', f), antes = f.getBoundingClientRect().top;
  apaga();
  f.classList.add('viva');
  i.classList.add('larga');
  const n = [...trilho.children].indexOf(i), t = porId[i.dataset.id];
  f.dataset.vez = n;
  if (t) {
    enche(i, f, t);
    if (!t.det) pedido = setTimeout(() => Dados.detalhe(t).then(() => { if (i.classList.contains('larga')) enche(i, f, t); }), 380);
  } else $('.info', f).innerHTML = '';
  scrollBy(0, f.getBoundingClientRect().top - antes);   // a fileira de cima encolheu: compensa sem pulo
  const jeito = jaLa ? 'auto' : 'smooth', vao = parseFloat(getComputedStyle(trilho).columnGap) || 0;
  trilho.scrollTo({ left: n * ($('.quadro', i).offsetHeight * 2 / 3 + vao), behavior: jeito });
  scrollTo({ top: f.getBoundingClientRect().top + scrollY - $('.topo').offsetHeight, behavior: jeito });
  marcaClipe(i);
  // A ficha e a figura larga dos vizinhos chegam antes do foco: o cartão já cresce com a figura certa.
  clearTimeout(relogioVizinhos);
  relogioVizinhos = setTimeout(() => {
    if (!i.classList.contains('larga')) return;
    const p = i.previousElementSibling, n = i.nextElementSibling;
    for (const v of [n, p, n && n.nextElementSibling]) {
      const o = v && porId[v.dataset.id];
      if (o && o.tipo !== 'canal') Dados.detalhe(o).then(d => { if (d && d.fundo) new Image().src = tam(d.fundo, 780); });
    }
  }, 450);
}
let relogioVizinhos;

// ------------------------------------------------------------------ trechos no cartão em foco
/** Parado um instante num cartão, trechos do filme (ou da série) tocam dentro dele, pulando de uma parte para outra.
 *  O vídeo fica atrás da página: ela abre um buraco do tamanho do cartão, e o nome e a borda continuam por cima. */
let relogioClipe, clipeItem = null;
function marcaClipe(i) {
  paraClipe();
  const t = porId[i.dataset.id];
  if (!t || t.tipo === 'canal' || !querPrevia() || !window.Aparelho || !Aparelho.clipe) return;
  relogioClipe = setTimeout(async () => {
    if (!i.classList.contains('larga') || document.hidden) return;
    if (t.tipo === 'serie' && !t.det) { await Dados.detalhe(t); if (!i.classList.contains('larga') || clipeItem) return; }
    // Filme: a duração da ficha deixa o vídeo abrir direto no trecho (bem mais rápido); no máximo 1,5 s esperando.
    if (t.tipo === 'filme' && !t.det) { await Promise.race([Dados.detalhe(t), new Promise(ok => setTimeout(ok, 1500))]); if (!i.classList.contains('larga') || clipeItem) return; }
    const p = montaPedido(t);
    if (!p || !i.isConnected) return;
    const q = $('.quadro', i).getBoundingClientRect(), r = devicePixelRatio || 1;
    if (q.bottom < 0 || q.top > innerHeight) return;
    clipeItem = i;
    furo(q);
    corpo.classList.add('clipe');
    Aparelho.clipe(JSON.stringify({ tipo: t.tipo, dur: t.tipo === 'filme' && t.det && t.det.dur || 0, item: p.itens[p.i], x: Math.round(q.left * r), y: Math.round(q.top * r), w: Math.round(q.width * r), h: Math.round(q.height * r) }));
  }, 700);
}
function furo(q) {
  let f = $('#furo');
  if (!f) { f = document.createElement('div'); f.id = 'furo'; $('#tinta').before(f); }
  Object.assign(f.style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px' });
  [['--fx', q.left], ['--fy', q.top], ['--fw', q.width], ['--fh', q.height]].forEach(([k, v]) => corpo.style.setProperty(k, v + 'px'));
}
function paraClipe() {
  clearTimeout(relogioClipe);
  if (!clipeItem) return;
  if (clipeItem.matches('.banner')) window.seguraBanner = false;
  clipeItem.classList.remove('rodando');
  clipeItem = null;
  corpo.classList.remove('clipe');
  Aparelho.paraClipe();
}
addEventListener('scroll', () => { if (clipeItem && !clipeItem.matches('.tv-video')) paraClipe(); }, { passive: true });
function enche(i, f, t) {
  const c = $('.cena', i), chave = t.det && t.det.fundo || t.img;
  if (c.dataset.chave !== chave) { c.dataset.chave = chave; c.innerHTML = foto(t, '', 780); }
  const d = t.det || {}, e = paradaEm(t), segue = 'toca' in i.dataset;
  $('.info', f).innerHTML = segue && t.tipo === 'serie' ? `<p class="dados">${siglaDaParada(t)}${e ? ` <i>•</i> ${esc(e.nome)}` : ''}</p><p>${resta(t)}</p>`
    : `<p class="dados">${dados(t, true)}</p><p>${esc(segue ? resta(t) : d.sinopse || '')}</p>`;
}

// ------------------------------------------------------------------ página do título
const GOSTOS = [['nao', 'Não gostei'], ['sim', 'Gostei'], ['amei', 'Amei']];
const gostoDe = id => { const g = guardado.le('gosto')[id]; return typeof g === 'number' ? 'sim' : g || ''; };
const acao = (icone, nome, atributos, extra = '') => `<button class="acao" ${atributos}>${icone}<span>${nome}</span>${extra}</button>`;
const rumo = (icone, nome, href) => `<a class="acao" href="${href}">${icone}<span>${nome}</span></a>`;
let abertaTemp = {};

function titulo(id, sub) {
  const t = porId[id];
  if (!t || t.tipo === 'canal' || !aparece(t)) return naoAchei();
  document.title = t.titulo + ' | Europlay';
  const d = t.det, serie = t.tipo === 'serie', aqui = '#/titulo/' + id;
  const cabeca = `<h1 class="forte${t.adulto ? ' pequeno' : ''}" ${maior(t.titulo)}>${esc(t.titulo)}</h1><p class="dados">${dados(t)} ${selos(t)}</p>`;
  const partes = { episodios, parecidos, creditos, idioma };
  if (partes[sub]) partes[sub](t, cabeca);
  else {
    const v = visto[id], ep = serie && d && d.episodios.length ? paradaEm(t) || d.episodios[0] : null, pro = andamento(t), na = !!lista[id], meu = gostoDe(id);
    const trailer = d && (d.trailer.match(/(?:v=|be\/|embed\/|^)([\w-]{11})(?![\w-])/) || [])[1];
    const texto = ep && v && ep.sinopse || d && d.sinopse;
    tela.innerHTML = `<main class="titulo"><div class="palco">${foto(t)}</div><button class="voltar" data-voltar aria-label="Voltar">${ic.volta}</button><img class="marca" src="img/logo.png" alt="">
      <div class="coluna">${cabeca}
        ${t.nota >= 7 ? `<p class="nota"><b>${t.nota.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</b> Bem avaliado</p>` : ''}
        ${ep && v ? `<h2>${esc(ep.nome)}</h2>` : ''}${texto ? `<p class="resumo">${esc(texto)}</p>` : ''}
        ${!serie && d && d.elenco ? `<p class="credito">Elenco: ${esc(d.elenco.split(/\s*,\s*/).slice(0, 3).join(', '))}</p>` : ''}${!serie && d && d.direcao ? `<p class="credito">Direção: ${esc(d.direcao)}</p>` : ''}
        ${t.audio ? `<p class="credito">${esc(t.audio)}</p>` : ''}
        ${t.erro ? `<p class="credito">O servidor não respondeu com os detalhes.</p>` : ''}
        <div class="polegares" role="group" aria-label="O que você achou">${GOSTOS.map(([k, n]) => `<button data-gosto="${id}" data-k="${k}" aria-label="${n}" aria-pressed="${meu === k}" class="${k}">${k === 'amei' ? ic.amei : ic.gosto}</button>`).join('')}</div>
        <div class="lista-acoes">
          ${t.erro ? acao(ic.inicio, 'Tentar de novo', 'data-denovo') : ''}
          <a class="acao principal" href="${aqui}" data-toca="${id}">${ic.play}<span>${!v ? 'Assistir' + (serie ? ' T1 E1' : '') : 'Continuar' + (serie ? ' ' + siglaDaParada(t) : '')}</span>${pro ? `<em class="mini"><i style="width:${pro}%"></i></em>` : ''}</a>
          ${v ? `<a class="acao" href="${aqui}" data-toca="${id}" data-zero>${ic.inicio}<span>Assistir desde o início</span></a>` : ''}
          ${serie ? rumo(ic.episodios, 'Mais episódios', aqui + '/episodios') : ''}
          ${trailer ? acao(ic.filme, 'Trailer', `data-trailer="${trailer}"`) : ''}
          ${rumo(ic.parecidos, serie ? 'Séries semelhantes' : 'Títulos semelhantes', aqui + '/parecidos')}
          ${rumo(ic.fala, 'Idioma e legendas', aqui + '/idioma')}
          ${v ? acao(ic.tira, 'Tirar de Continuar assistindo', `data-esquece="${id}"`) : ''}
          ${acao(na ? ic.feito : ic.mais, na ? 'Na Minha lista' : 'Adicionar à Minha lista', `data-lista="${id}" aria-pressed="${na}"`)}
          ${rumo(ic.info, 'Créditos e mais informações', aqui + '/creditos')}
          ${conta.tv ? '' : acao(ic.manda, 'Compartilhar', `data-manda="${id}"`)}
        </div></div></main>`;
    if (d) marcaPrevia(t);
  }
  tela.onclick = e => {
    const n = e.target.closest('[data-temp]'), i = e.target.closest('[data-idioma]'), p = e.target.closest('[data-parte]');
    if (n) { abertaTemp[id] = +n.dataset.temp; refaz(); }
    else if (i) { const o = guardado.le('idioma'); o[i.dataset.idioma] = i.dataset.v; guardado.grava('idioma', o); refaz(); }
    else if (p) $('#p-' + p.dataset.parte).scrollIntoView({ block: 'start', behavior: 'smooth' });
    else if (e.target.closest('[data-denovo]')) { t.erro = false; refaz(); }
  };
  if (!d && !t.erro) Dados.detalhe(t).then(r => { t.erro = !r; if (atual.startsWith(aqui)) refaz(); });
}

const folha = (classe, cabeca, esquerda, direita) => {
  tela.innerHTML = `<main class="titulo folha ${classe}"><button class="voltar" data-voltar aria-label="Voltar">${ic.volta}</button><div class="coluna">${cabeca}${esquerda}</div><div class="lado">${direita}</div></main>`;
};

function episodios(t, cabeca) {
  const d = t.det;
  if (!d) return folha('', cabeca, '', t.erro ? '<div class="vazio"><p>O servidor não respondeu com os episódios.</p><button class="bt cor" data-denovo>Tentar de novo</button></div>' : '<p class="conta">Buscando os episódios…</p>');
  const l = d.episodios, parada = paradaEm(t), temps = [...new Set(l.map(e => e.temp))];
  if (!l.length) return folha('', cabeca, '', '<p class="conta">Esta série ainda não tem episódios na sua lista.</p>');
  if (!temps.includes(abertaTemp[t.id])) abertaTemp[t.id] = (parada || l[0]).temp;
  const qual = abertaTemp[t.id];
  folha('', cabeca, `<div class="lista-acoes" role="group" aria-label="Temporadas">${temps.map(n => `<button class="acao" data-temp="${n}" aria-pressed="${n === qual}"><span>${n ? 'Temporada ' + n : 'Especiais'}</span><small>${quantos(l.filter(e => e.temp === n).length, 'episódio', 'episódios')}</small></button>`).join('')}</div>`,
    l.map((e, i) => e.temp !== qual ? '' : `<a class="episodio ${e === parada ? 'parada' : ''}" href="#/titulo/${t.id}/episodios" data-toca="${t.id}" data-ep="${i}">
      <span class="quadro">${e.img ? `<img src="${esc(tam(e.img, 342))}" alt="" loading="lazy" decoding="async">` : ''}${barrinha(Math.min(100, e.pro || 0))}</span>
      <span><strong>${e.num}. ${esc(e.nome)}</strong><span class="miudo">${[e.dur && minutos(e.dur), e === parada && 'você parou aqui'].filter(Boolean).join(' • ')}</span>${e.sinopse ? `<span class="fala">${esc(e.sinopse)}</span>` : ''}</span></a>`).join(''));
}

function parecidos(t, cabeca) {
  const l = (grupos[t.tipo].get(t.grupo) || []).filter(o => o !== t).slice(0, 40);
  folha('', cabeca, `<p class="conta">Mais de ${esc(t.grupo)}</p>`, l.length ? `<div class="grade">${l.map(cartaz).join('')}</div>` : '<p class="conta">Nada parecido por enquanto.</p>');
}

function creditos(t, cabeca) {
  const d = t.det || {}, emLinhas = s => s ? s.split(/\s*,\s*/) : [];
  const l = [['Sinopse', d.sinopse ? [d.sinopse] : []], ['Direção', emLinhas(d.direcao)], ['Elenco', emLinhas(d.elenco)], ['Gêneros', emLinhas(d.genero)], ['Lançamento', d.data ? [d.data] : []],
    ['Classificação etária', d.idade ? [/^\d+$/.test(d.idade) ? `Não recomendado para menores de ${d.idade} anos` : d.idade] : []], ['Na sua lista', [t.grupo, t.nome]]].filter(x => x[1].length);
  folha('creditos', cabeca, `<div class="lista-acoes">${l.map(([n], i) => `<button class="acao" data-parte="${i}"><span>${n}</span></button>`).join('')}</div>`,
    l.map(([n, x], i) => `<section id="p-${i}"><h2>${n}</h2>${x.map(y => `<p>${esc(y)}</p>`).join('')}</section>`).join(''));
}

const IDIOMAS = { audio: [['pt', 'Português, quando tiver'], ['original', 'Idioma original']], legenda: [['pt', 'Em português, quando tiver'], ['nao', 'Sem legendas']] };
function idioma(t, cabeca) {
  const o = guardado.le('idioma'), grupo = (k, n) => `<section><h2>${n}</h2>${IDIOMAS[k].map(([v, x]) => `<button class="acao" data-idioma="${k}" data-v="${v}" aria-pressed="${(o[k] || 'pt') === v}">${ic.feito}<span>${x}</span></button>`).join('')}</section>`;
  folha('idioma', cabeca, '<p class="conta">Vale para tudo o que você assistir neste perfil. Durante o vídeo, dá para escolher entre os idiomas que ele traz.</p>', grupo('audio', 'Áudio') + grupo('legenda', 'Legendas'));
}

function naoAchei() {
  tela.innerHTML = `<main class="pagina lista"><div class="vazio"><h2>Este título não está na sua lista</h2>
    <p>Ele pode ter saído do ar.</p><a class="bt cor" href="#/">Voltar para o início</a></div></main>`;
}

// ------------------------------------------------------------------ prévia em vídeo atrás da página do título
/** O próprio filme (ou o episódio da vez) começa a tocar atrás da página, de onde o "Assistir" começaria.
 *  Ao apertar "Assistir", o aparelho passa esse mesmo vídeo para a tela cheia, sem recomeçar. */
let relogioPrevia, previaChave = '', previaTitulo = null;
const querPrevia = () => guardado.le('ajustes').previa !== 'nao';
function marcaPrevia(t) {
  if (!deitado() || !querPrevia()) return;
  const aqui = atual;
  if (previaChave === aqui) return;   // já está tocando (a página só foi redesenhada)
  clearTimeout(relogioPrevia);
  relogioPrevia = setTimeout(() => {
    if (atual !== aqui || document.hidden) return;
    const p = montaPedido(t);
    if (!p) return;
    previaChave = aqui;
    previaTitulo = t;
    Aparelho.previa(JSON.stringify({ tipo: t.tipo, item: p.itens[p.i], pos: p.pos || 0 }));
  }, 700);
}
/** 30 s sem ninguém mexer, com o filme tocando atrás: a página some devagar e o mesmo vídeo segue no player, sem os controles. */
let relogioCalma, engole = 0;
function calma() {
  clearTimeout(relogioCalma);
  if (!corpo.classList.contains('previa')) return;
  relogioCalma = setTimeout(() => {
    corpo.classList.add('so-filme');
    const t = previaTitulo, aqui = atual;
    relogioCalma = setTimeout(() => { if (t && atual === aqui && corpo.classList.contains('so-filme')) toca(t, undefined, false, true); }, 2600);
  }, +(sessionStorage.calma || 30000));
}
/** Qualquer toque ou tecla traz a página de volta. Diz se ela estava escondida. */
function acorda() {
  const tava = corpo.classList.contains('so-filme');
  corpo.classList.remove('so-filme');
  calma();
  return tava;
}
addEventListener('keydown', e => {
  if (acorda() && !['Escape', 'Backspace', 'GoBack', 'BrowserBack'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }   // a tecla só mostra a página
}, true);
addEventListener('pointerdown', () => { if (acorda()) engole = Date.now(); }, true);
addEventListener('click', e => { if (Date.now() - engole < 1500) { engole = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
['wheel', 'mousemove'].forEach(t => addEventListener(t, () => { if (corpo.classList.contains('previa')) acorda(); }, { passive: true }));

function paraPrevia() {
  clearTimeout(relogioPrevia);
  clearTimeout(relogioCalma);
  corpo.classList.remove('so-filme');
  if (previaChave) Aparelho.paraPrevia();
  previaChave = '';
  corpo.classList.remove('previa');
}

// ------------------------------------------------------------------ ao vivo: categorias à esquerda, prévia do canal à direita
// O servidor só tem grupos soltos; aqui eles viram subcategorias dentro de temas.
let grupoCanal = '', escolhendo = false;
const TEMAS = [
  ['Abertos', /^(abertos|globo filiais|sbt filiais|record filiais|band filiais|\+ ?sbt)$/],
  ['Esportes', /^(esportes|espn|sportv|premiere|esportes pay-per-view|cazetv|caze tv)$/],
  ['Filmes e Séries', /^(filmes e series|hbo|telecine|\+ ?hbo ?max|\+ ?disney|\+ ?paramount|\+ ?prime.*)$/],
  ['Infantis', /infantis/],
  ['Notícias e Variedades', /^(noticias|documentarios|variedades|musica|religiosos|reality|eventos e novidades)$/],
  ['24 Horas', /^(24 horas|\+ ?fast|\+ ?pluto ?tv.*)$/],
  ['Internacionais', /^(argentina|chile|estados unidos|mexico|portugal|uruguay|uruguai)$/],
  ['Qualidade', /^(uhd 4k|4k|legendados)$/],
  ['Rádios', /^radios?$/],
];
const semAcento = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^canais\s*\|\s*/, '').trim();
const SIGLAS = /^(hbo|espn|sbt|uhd|4k|ppv|tv|br|us|dazn|eua|uk|fhd|hd|sd)$/i;
const ACENTOS = { series: 'Séries', noticias: 'Notícias', documentarios: 'Documentários', musica: 'Música', radios: 'Rádios', mexico: 'México', caze: 'Cazé', sportv: 'SporTV', cazetv: 'CazéTV', plutotv: 'PlutoTV', hbomax: 'HBO Max', reality: 'Reality' };
/** "CANAIS | GLOBO FILIAIS" -> "Globo Filiais" */
const nomeGrupo = g => g.replace(/^canais\s*\|\s*/i, '').toLowerCase().split(/(\s+|-|\/)/).map((p, i) => {
  if (!p.trim() || /^(-|\/)$/.test(p)) return p;
  const so = p.replace(/^\+/, ''), mais = p.startsWith('+') ? '+' : '';
  if (SIGLAS.test(so)) return mais + so.toUpperCase();
  if (i && /^(e|de|da|do|das|dos)$/.test(so)) return mais + so;
  const a = ACENTOS[so] || so;
  return mais + a[0].toUpperCase() + a.slice(1);
}).join('');
function temasCanais() {
  const fav = Object.keys(canaisFav).map(id => porId[id]).filter(t => t && limpo(t));
  const vistos = recentes(canais).filter(Boolean).slice(0, 30);
  const cats = [];
  if (fav.length) cats.push({ n: 'Favoritos', subs: [{ n: 'Favoritos', l: fav }] });
  if (vistos.length) cats.push({ n: 'Vistos há pouco', subs: [{ n: 'Vistos há pouco', l: vistos }] });
  const tema = new Map([...TEMAS.map(([n]) => [n, []]), ['Outros', []]]);
  for (const [g, l] of doTipo('canal')) {
    const s = semAcento(g), t = (TEMAS.find(([, re]) => re.test(s)) || ['Outros'])[0];
    tema.get(t).push({ n: nomeGrupo(g), l });
  }
  for (const [n, subs] of tema) if (subs.length) cats.push({ n, subs });
  return cats;
}
const tv = { cat: -1, sub: -1, foco: '', canal: '' };   // onde a pessoa está na lista e o canal da prévia
let relogioTv, epgs = {}, tvCats = [], tvVolta = null;
// O voltar do controle (e do navegador) sobe um nível na lista de canais.
addEventListener('popstate', () => { if (atual === '#/aovivo' && location.hash === '#/aovivo' && tvVolta) tvVolta(); });
const ROW = 80;   // canais desenhados por vez
function aoVivo() {
  document.title = 'Canais ao vivo | Europlay';
  if (!doTipo('canal').length) { tela.innerHTML = T.length ? '<main class="pagina lista"><h1 class="forte">Canais ao vivo</h1><div class="vazio"><p>Sua lista não tem canais ao vivo.</p></div></main>' : semTitulos(); return; }
  let cats = tvCats = temasCanais();
  if (tv.cat >= cats.length) { tv.cat = -1; tv.sub = -1; }
  const noSite = !!Aparelho.somPrevia;
  tela.innerHTML = `<main class="pagina lista aovivo"><div class="cabeca"><h1 class="forte">Canais ao vivo</h1><button class="bt" data-abre="guia">Guia de programação</button></div>
    <div class="tv">
      <nav class="tv-lista" aria-label="Categorias de canais"></nav>
      <section class="tv-palco" aria-live="polite">
        <div class="tv-video"><img class="tv-logo" alt="">
          <div class="tv-cima"><b class="tv-nome"></b><span class="tv-vivo">AO VIVO</span></div>
          <div class="tv-baixo">${noSite ? `<button class="tv-bt" data-tv-som aria-label="Som">${ic.som}</button>` : ''}<span class="tv-barra"><i></i></span><span class="tv-vivo2">AO VIVO</span><button class="tv-bt" data-tv-cheia aria-label="Assistir em tela cheia">${ic.cheia}</button></div>
        </div>
        <div class="tv-info"><span class="tv-mini"><img alt=""></span>
          <div class="tv-agora"><small></small><b></b><span></span></div><div class="tv-prox"><small>Próximo programa</small><b></b><span></span></div></div>
      </section>
    </div></main>`;
  const lista = $('.tv-lista');
  const desenha = foco => {
    const cat = cats[tv.cat], sub = cat && cat.subs[tv.sub];
    let html = '';
    if (!cat) html = cats.map((c, i) => linhaTv(`data-cat="${i}"`, primeiroDe(c), c.n, quantos(c.subs.reduce((n, s) => n + s.l.length, 0), 'canal', 'canais'))).join('');
    else if (!sub) html = `<button class="tv-linha tv-volta" data-volta-tv>${ic.volta}<b>${esc(cat.n)}</b></button>` + cat.subs.map((s, i) => linhaTv(`data-sub="${i}"`, s.l[0], s.n, quantos(s.l.length, 'canal', 'canais'))).join('');
    else html = `<button class="tv-linha tv-volta" data-volta-tv>${ic.volta}<b>${esc(cat.subs.length > 1 ? sub.n : cat.n)}</b></button>`;
    lista.innerHTML = html;
    lista.scrollTop = 0;
    if (sub) maisCanais(sub.l);
    const f = foco && $(foco, lista) || $('.tv-linha:not(.tv-volta)', lista) || $('.tv-linha', lista);
    if (f) { ($('.tv-abre', f) || f).focus({ preventScroll: true }); aparece(f); }
    previaDe(f);
  };
  const maisCanais = l => {
    const tem = $$('[data-canal]', lista).length;
    if (tem >= l.length) return;
    lista.insertAdjacentHTML('beforeend', l.slice(tem, tem + ROW).map(t => `<div class="tv-linha tv-canal${t.id === tv.canal ? ' vez' : ''}" data-linha="${t.id}">
      <button class="tv-abre" data-canal="${t.id}" data-toca="${t.id}"><span class="tv-ico">${t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy">` : ''}</span><b>${esc(t.titulo)}</b>${ic.play}</button>
      <button class="tv-estrela" data-fav="${t.id}" aria-label="Favorito" aria-pressed="${!!canaisFav[t.id]}">${ic.estrela}</button></div>`).join(''));
  };
  lista.addEventListener('scroll', () => {
    const sub = cats[tv.cat] && cats[tv.cat].subs[tv.sub];
    if (sub && lista.scrollTop + lista.clientHeight > lista.scrollHeight - 500) maisCanais(sub.l);
  }, { passive: true });
  const sobe = () => history.pushState({ n: passos, tv: 1 }, '');
  const abreCat = i => { tv.cat = i; tv.sub = cats[i].subs.length === 1 ? 0 : -1; sobe(); desenha(); };
  const volta = tvVolta = () => {
    const cat = cats[tv.cat];
    if (cat && tv.sub >= 0 && cat.subs.length > 1) { const s = tv.sub; tv.sub = -1; desenha(`[data-sub="${s}"]`); }
    else if (cat) {
      const nome = cat.n; tv.cat = -1; tv.sub = -1;
      cats = tvCats = temasCanais();   // a estrela pode ter criado ou esvaziado Favoritos
      desenha(`[data-cat="${Math.max(0, cats.findIndex(c => c.n === nome))}"]`);
    }
  };
  const voltaUm = () => { if (tv.cat < 0) return; if (history.state && history.state.tv) history.back(); else volta(); };
  tela.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.abre === 'guia' && Aparelho.somPrevia) { e.stopPropagation(); abreGuia(); }   // no navegador não há o guia do app
    else if ('cat' in b.dataset) abreCat(+b.dataset.cat);
    else if ('sub' in b.dataset) { tv.sub = +b.dataset.sub; sobe(); desenha(); }
    else if ('voltaTv' in b.dataset) voltaUm();
    else if (b.dataset.fav) {
      const t = porId[b.dataset.fav], sim = !canaisFav[t.id];
      favorita(t, sim);
      b.setAttribute('aria-pressed', sim);
    } else if ('tvCheia' in b.dataset) { const t = porId[tv.canal]; if (t) toca(t); }
    else if ('tvSom' in b.dataset) Aparelho.somPrevia();
  };
  // Mouse e controle: a prévia segue o que está em foco ou embaixo do ponteiro.
  lista.addEventListener('focusin', e => { aparece(e.target.closest('.tv-linha')); previaDe(e.target); });
  lista.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('.tv-linha'); if (b && !teclas) previaDe(b); });   // só mouse: no iPhone o toque viraria "passar por cima" e gastaria o primeiro toque
  tela.onkeydown = e => {
    const eu = document.activeElement;
    if (!lista.contains(eu)) return;
    const linhas = $$('.tv-linha', lista), linha = eu.closest('.tv-linha'), n = linhas.indexOf(linha);
    const vai = l => { if (!l) return; const alvo = $('.tv-abre', l) || l; alvo.focus({ preventScroll: true }); aparece(l); };
    let usou = true;
    if (e.key === 'ArrowDown') { vai(linhas[n + 1]); const sub = cats[tv.cat] && cats[tv.cat].subs[tv.sub]; if (sub && n > linhas.length - 6) maisCanais(sub.l); }
    else if (e.key === 'ArrowUp') { if (n > 0) vai(linhas[n - 1]); else foca($('.menu [aria-current]') || $('.menu a')); }
    else if (e.key === 'ArrowRight') { if (eu.matches('.tv-abre')) $('.tv-estrela', linha).focus({ preventScroll: true }); else if (eu.matches('[data-cat],[data-sub]')) eu.click(); else if (eu.matches('.tv-estrela')) $('[data-tv-cheia]').focus(); }
    else if (e.key === 'ArrowLeft') { if (eu.matches('.tv-estrela')) $('.tv-abre', linha).focus({ preventScroll: true }); else voltaUm(); }
    else usou = false;
    if (usou) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const aparece = l => {
    if (!l) return;
    const a = l.offsetTop, b = a + l.offsetHeight;
    if (a < lista.scrollTop + 8) lista.scrollTop = a - 8;
    else if (b > lista.scrollTop + lista.clientHeight - 8) lista.scrollTop = b - lista.clientHeight + 8;
  };
  desenha(tv.foco);
}
const primeiroDe = c => c.subs[0] && c.subs[0].l[0];
function linhaTv(dados, t, nome, conta) {
  return `<button class="tv-linha tv-grupo" ${dados}><span class="tv-ico">${t && t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy">` : ''}</span><span class="tv-texto"><b>${esc(nome)}</b><small>${conta}</small></span>${ic.seta}</button>`;
}
/** O canal da prévia: o próprio canal, ou o primeiro da categoria ou subcategoria em foco. */
function previaDe(el) {
  if (!el) return;
  const cats = tvCats, b = el.closest('[data-canal],[data-cat],[data-sub],[data-linha]');
  let t = null;
  if (b && b.dataset.canal) t = porId[b.dataset.canal];
  else if (b && b.dataset.linha) t = porId[b.dataset.linha];
  else if (b && 'cat' in b.dataset) t = primeiroDe(cats[+b.dataset.cat] || { subs: [] });
  else if (b && 'sub' in b.dataset) { const c = cats[tv.cat]; t = c && c.subs[+b.dataset.sub] && c.subs[+b.dataset.sub].l[0]; }
  else { const c = cats[tv.cat], s = c && c.subs[Math.max(0, tv.sub)]; t = s && s.l[0]; }
  if (b) tv.foco = seletorTv(b);
  if (!t) return;
  mostraCanal(t);
  clearTimeout(relogioTv);
  if (t.id === tv.canal && clipeItem) return;
  relogioTv = setTimeout(() => tocaPrevia(t), 650);
}
const seletorTv = b => b.dataset.canal ? `[data-canal="${b.dataset.canal}"]` : 'cat' in b.dataset ? `[data-cat="${b.dataset.cat}"]` : 'sub' in b.dataset ? `[data-sub="${b.dataset.sub}"]` : '';
const hora = s => new Date(s * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** Nome, logo e programação do canal no palco, antes mesmo do vídeo chegar. */
function mostraCanal(t) {
  const p = $('.tv-palco');
  if (!p) return;
  $$('.tv-canal.vez').forEach(x => x.classList.toggle('vez', x.dataset.linha === t.id));
  const minha = $(`.tv-canal[data-linha="${t.id}"]`);
  if (minha) minha.classList.add('vez');
  if (p.dataset.canal === t.id) return;
  p.dataset.canal = t.id;
  $('.tv-nome', p).textContent = t.titulo;
  const logo = $('.tv-logo', p), mini = $('.tv-mini img', p);
  logo.src = mini.src = t.img || ''; logo.hidden = mini.hidden = !t.img;
  $('.tv-agora small', p).textContent = 'Agora na ' + t.titulo;
  programacao(t, null);
  const e = epgs[t.id];
  if (e && Date.now() - e.em < 5 * 60000) programacao(t, e.l);
  else if (Aparelho.epg) { const ped = montaPedido(t); if (ped) Aparelho.epg(t.id, JSON.stringify(ped.itens[ped.i])); }
}
function programacao(t, l) {
  const p = $('.tv-palco');
  if (!p || p.dataset.canal !== t.id) return;
  const agora = Date.now() / 1000, i = l ? l.findIndex(x => x.a <= agora && x.b > agora) : -1, o = l && l[i], d = l && (l[i + 1] || (i < 0 ? l.find(x => x.a > agora) : null));
  $('.tv-agora b', p).textContent = o ? o.t : l ? 'Sem programação agora' : 'Carregando a programação…';
  $('.tv-agora span', p).textContent = o ? hora(o.a) + ' – ' + hora(o.b) : '';
  $('.tv-prox', p).hidden = !d;
  if (d) { $('.tv-prox b', p).textContent = d.t; $('.tv-prox span', p).textContent = hora(d.a) + ' – ' + hora(d.b); }
  $('.tv-barra i', p).style.width = o ? Math.min(100, (agora - o.a) / (o.b - o.a) * 100) + '%' : '100%';
}
/** Resposta do aparelho com a programação curta do servidor (títulos em base64). */
function chegouEpg(r) {
  if (!r || !r.k) return;
  const dec = s => { try { return new TextDecoder().decode(Uint8Array.from(atob(s || ''), c => c.charCodeAt(0))).trim(); } catch (e) { return s || ''; } };
  const l = ((r.r && r.r.epg_listings) || []).map(x => ({ t: dec(x.title), a: +x.start_timestamp, b: +(x.stop_timestamp || x.end_timestamp) })).filter(x => x.t && x.a && x.b).sort((x, y) => x.a - y.a);
  epgs[r.k] = { l, em: Date.now() };
  linhaGuia(r.k, l);
  const t = porId[r.k];
  if (t) programacao(t, l);
}
const pedeEpg = t => { const ped = montaPedido(t); if (ped && Aparelho.epg) Aparelho.epg(t.id, JSON.stringify(ped.itens[ped.i])); };

/** Guia de programação no navegador: os canais de uma subcategoria com o que passa agora, depois e mais tarde.
 *  No app da TV o botão abre o guia original do aparelho. */
function abreGuia() {
  if ($('.guia')) return;
  const cats = tvCats.length ? tvCats : temasCanais();
  if (!cats.length) return;
  let ci = Math.max(0, Math.min(tv.cat, cats.length - 1)), si = Math.max(0, tv.sub);
  const tocava = tv.canal, volta = document.activeElement;
  paraClipe();
  const g = document.createElement('div');
  g.className = 'guia';
  g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-label', 'Guia de programação');
  corpo.append(g);
  corpo.classList.add('com-guia');
  const desenha = () => {
    const c = cats[ci], sub = c.subs[Math.min(si, c.subs.length - 1)], l = sub.l.slice(0, 80);
    g.innerHTML = `<div class="guia-caixa"><div class="guia-topo"><h2>Guia de programação</h2><button class="tv-bt" data-fecha-guia aria-label="Fechar">${ic.xis}</button></div>
      <div class="categorias guia-cats">${cats.map((x, i) => `<button data-gc="${i}" aria-pressed="${i === ci}">${esc(x.n)}</button>`).join('')}</div>
      ${c.subs.length > 1 ? `<div class="categorias guia-subs">${c.subs.map((x, i) => `<button data-gs="${i}" aria-pressed="${x === sub}">${esc(x.n)}</button>`).join('')}</div>` : ''}
      <div class="guia-cab"><span>Canal</span><span>Agora</span><span>Depois</span><span>Mais tarde</span></div>
      <div class="guia-linhas">${l.map(t => `<button class="guia-linha" data-toca="${t.id}" data-guia="${t.id}"><span class="guia-canal"><span class="tv-ico">${t.img ? `<img src="${esc(t.img)}" alt="" loading="lazy">` : ''}</span><b>${esc(t.titulo)}</b></span>
        <span class="guia-prog" data-p="0"><i>Carregando…</i></span><span class="guia-prog" data-p="1"></span><span class="guia-prog" data-p="2"></span></button>`).join('')}</div></div>`;
    l.forEach((t, i) => { const e = epgs[t.id]; if (e && Date.now() - e.em < 5 * 60000) linhaGuia(t.id, e.l); else setTimeout(() => { if (g.isConnected && $(`[data-guia="${t.id}"]`, g)) pedeEpg(t); }, i * 80); });
    const f = $('[aria-pressed=true]', $('.guia-subs', g) || $('.guia-cats', g));
    if (f) f.parentNode.scrollLeft = f.offsetLeft - 100;
  };
  const fecha = () => {
    if (!g.isConnected) return;
    g.remove(); corpo.classList.remove('com-guia');
    removeEventListener('keydown', tecla, true);
    if (volta && volta.focus) volta.focus({ preventScroll: true });
    const t = porId[tocava];
    if (t && atual === '#/aovivo') tocaPrevia(t);
  };
  const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fecha(); } };
  addEventListener('keydown', tecla, true);
  g.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target === g) fecha(); return; }
    if ('fechaGuia' in b.dataset) fecha();
    else if (b.dataset.gc) { ci = +b.dataset.gc; si = 0; desenha(); }
    else if (b.dataset.gs) { si = +b.dataset.gs; desenha(); }
    else if (b.dataset.toca) { g.remove(); corpo.classList.remove('com-guia'); removeEventListener('keydown', tecla, true); }   // o clique segue e o canal abre em tela cheia
  });
  desenha();
  $('[data-fecha-guia]', g).focus();
}
function linhaGuia(id, l) {
  const linha = $(`.guia [data-guia="${id}"]`);
  if (!linha) return;
  const agora = Date.now() / 1000, i = l.findIndex(x => x.a <= agora && x.b > agora), seguintes = i >= 0 ? l.slice(i, i + 3) : l.filter(x => x.a > agora).slice(0, 3);
  $$('.guia-prog', linha).forEach((c, k) => {
    const p = seguintes[k];
    if (!p) { c.innerHTML = k ? '' : '<i>Sem programação</i>'; return; }
    const vivo = p.a <= agora;
    c.innerHTML = `<b>${esc(p.t)}</b><small>${hora(p.a)} – ${hora(p.b)}</small>${vivo ? `<span class="tv-barra"><i style="width:${Math.min(100, (agora - p.a) / (p.b - p.a) * 100)}%"></i></span>` : ''}`;
  });
}

function tocaPrevia(t) {
  const v = $('.tv-video');
  if (!v || atual !== '#/aovivo' || document.hidden || !window.Aparelho || !Aparelho.clipe) return;
  const ped = montaPedido(t);
  if (!ped) return;
  paraClipe();
  tv.canal = t.id;
  mostraCanal(t);
  const q = v.getBoundingClientRect(), r = devicePixelRatio || 1;
  clipeItem = v;
  furo(q);
  corpo.classList.add('clipe');
  Aparelho.clipe(JSON.stringify({ tipo: 'canal', alvo: '.tv-video', item: ped.itens[ped.i], x: Math.round(q.left * r), y: Math.round(q.top * r), w: Math.round(q.width * r), h: Math.round(q.height * r) }));
}

// ------------------------------------------------------------------ grupo e busca
// ------------------------------------------------------------------ aba Adulto
/** A aba Adulto é um mundo à parte: o continuar, os favoritos e a busca dela só têm adulto, e o resto do app nunca mostra adulto. */
let grupoAdulto = '', procuraAdulto = '', giraAdulto = 0, jaAdulto = null;
const ehAdulto = t => !!(t && t.adulto);
const quatroK = t => /\b(4k|uhd|2160p?)\b/i.test(t.nome + ' ' + t.grupo) || !!(t.det && t.det.alt >= 2000);
const icAd = {
  casa: linha('M3 11 12 4l9 7M5.500 9.500V20h4.500v-6h4v6h4.500V9.500'),
  busca: linha('M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 21 21'),
  relogio: linha('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.500 2'),
  coracao: ic.amei, grade: ic.parecidos,
  quatro: linha('M2.500 5h19v14h-19zM6 9v4h3.500M9.500 9v6M14 9v6M17.500 9 14 12.500 17.500 15'),
};
const tempoAd = (t, segue) => segue ? (t.tipo === 'serie' ? siglaDaParada(t) : resta(t)) : t.det && t.det.dur ? minutos(t.det.dur) : '';
const capaAd = t => fotosAd()[t.id] || (t.img && t.img !== (jaAdulto && jaAdulto.comum) ? tam(t.img, 342) : '');
const precisaFoto = t => !fotosAd()[t.id] && (!t.img || t.img === (jaAdulto && jaAdulto.comum));
// cena: cartão de Favoritos/Continuar, sempre com a foto de uma cena do próprio vídeo e trechos tocando com o mouse ou o seletor em cima
const cartaoAd = (t, segue, cena) => t.tipo === 'canal' ? canal(t) : (c => `<a class="ad-card${c || t.img || cena ? '' : ' sem-foto'}" href="#/titulo/${t.id}"${(cena ? !c : precisaFoto(t)) ? ` data-foto="${t.id}"` : ''}${cena ? ` data-cena="${t.id}"` : ''}${segue ? ` data-toca="${t.id}"` : ''} aria-label="${segue ? 'Continuar ' : ''}${esc(t.titulo)}"><span class="ad-quadro">${c ? `<img class="ad-img cheia" src="${esc(c)}" alt="" loading="lazy" decoding="async">` : cena ? (capaAd(t) ? `<img class="ad-img cheia" src="${esc(capaAd(t))}" alt="" loading="lazy" decoding="async">` : '<i class="ad-espera"></i>') : t.img ? `<img class="fundo" src="${esc(tam(t.img, 92))}" alt="" loading="lazy" decoding="async"><img class="ad-img" src="${esc(tam(t.img, 342))}" alt="" loading="lazy" decoding="async">` : `<b>${esc(t.titulo)}</b>`}${quatroK(t) ? '<em class="ad-4k">4K</em>' : ''}${(x => x ? `<em class="ad-tempo">${esc(x)}</em>` : '')(tempoAd(t, segue))}${segue ? barrinha(andamento(t)) : ''}</span><span class="ad-nome">${esc(t.titulo)}</span></a>`)(fotosAd()[t.id]);
const fileiraAd = (nome, l, tudo, segue, cena) => l.length ? `<section class="ad-fileira"><div class="ad-cabeca"><h2>${esc(nome)}</h2>${tudo ? `<a class="ad-todos" href="${tudo}">Ver todos <span aria-hidden="true">›</span></a>` : ''}</div><div class="ad-trilho">${l.map(t => cartaoAd(t, segue, cena)).join('')}</div></section>` : '';
const gradeAd = (l, cena) => `<div class="ad-grade">${l.map(t => cartaoAd(t, false, cena)).join('')}</div>`;

/** O estúdio vem no começo do nome ("[XXX] Brazzersexxtra 23 12 11 ..."): vira a categoria. */
const ESTUDIOS = { brazzersexxtra: 'Brazzers', brazzers: 'Brazzers', zzseries: 'Brazzers', nubiles: 'Nubiles', nubilesporn: 'Nubiles', trickyoldteacher: 'Tricky Old Teacher',
  herbigass: 'Her Big Ass', hunt4k: 'Hunt4K', tiny4k: 'Tiny4K', wowgirls: 'WowGirls', milfy: 'Milfy', freeusefantasy: 'FreeUse Fantasy', dadcrush: 'Dad Crush',
  shoplyfter: 'Shoplyfter', shoplyftermylf: 'Shoplyfter', pervmom: 'Perv Mom', familystrokes: 'Family Strokes', sislovesme: 'Sis Loves Me', exxxtrasmall: 'Exxxtra Small',
  mybabysittersclub: 'My Babysitters Club', sexart: 'SexArt', sisswap: 'Sis Swap', daughterswap: 'Daughter Swap', momswap: 'Mom Swap', badmilfs: 'Bad Milfs',
  therealworkout: 'The Real Workout', teenpies: 'Teen Pies', myfamilypies: 'My Family Pies', bffs: 'BFFs', massagerooms: 'Massage Rooms', passionhd: 'Passion HD',
  inthecrack: 'In The Crack', povd: 'POVD', pervtherapy: 'Perv Therapy', analtherapy: 'Anal Therapy', joymii: 'Joymii', '21sextury': '21Sextury', ft: 'FT',
  of: 'OnlyFans', cougar: 'Cougar Sightings', pornstarslikeitbig: 'Pornstars Like It Big', teensloveanal: 'Teens Love Anal', passiongames: 'Passion HD' };
const PALAVRA_SOLTA = new Set(['the', 'big', 'sexy', 'anal', 'team', 'xxx', 'sneaky', 'stella', 'blonde', 'curious', 'horny', 'hot', 'naughty', 'young', 'step', 'mommy', 'daddy']);
/** Nome da categoria, ou "~palavra" quando só a contagem decide (palavra que se repete vira categoria). */
function estudio(t, comum) {
  const n = t.nome, marcado = /\bxxx\b|\[adulto\]|transex|homossex|\[trans\]/i.test(n);
  if (/homossexual/i.test(n)) return 'Gay';
  if (/\[trans(exual)?\]/i.test(n)) return 'Trans';
  if (/brasileirinhas/i.test(n)) return 'Brasileirinhas';
  const s = n.replace(/^\s*xxx\s*[-:]\s*(xxx\s*-\s*)?/i, ' ').replace(/\[[^\]]*\]/g, ' ').trim();
  if (/^filme adulto \d/i.test(s)) return 'Filmes adultos';
  if (/^\d\d \d\d \d\d\b.*glory ?hole/i.test(s)) return 'Gloryhole';
  const w = (s.split(/[\s_.,:-]+/)[0] || '').toLowerCase();
  if (/^team ?skeet/i.test(s)) return 'Team Skeet';
  if (ESTUDIOS[w]) return ESTUDIOS[w];
  if (!marcado && t.img && t.img !== comum) return 'Filmes';   // filme comum que veio no grupo adulto (capa própria, sem [XXX])
  // "XxX: Estúdio - Título" e "Estúdio Com Nome 2023 06 07 ..." (nome antes da data)
  const m = /^\s*xxx\s*[-:]\s*(?:xxx\s*-\s*)?([^-:(]{3,24}?)\s+[-:]\s/i.exec(n) || /^([A-Za-z][A-Za-z0-9]*(?: [A-Za-z][A-Za-z0-9]*){0,3}) (?:19|20)?\d\d \d\d \d\d\b/.exec(s);
  if (m && !PALAVRA_SOLTA.has(m[1].toLowerCase())) return m[1].trim().replace(/\b\w/g, c => c.toUpperCase());
  return w.length >= 5 && !PALAVRA_SOLTA.has(w) && !/^\d/.test(w) ? '~' + w : 'Outros';
}
/** Montado uma vez por lista: as categorias (estúdios e canais), os lançamentos e o que é 4K. */
function baseAdulto() {
  if (jaAdulto && jaAdulto.T === T) return jaAdulto;
  const canais_ = grupos.canal ? [...grupos.canal].filter(([, l]) => l[0].adulto).map(([n, l]) => ({ nome: n, l, q: 'canal' })) : [];
  const vod = ['filme', 'serie'].flatMap(q => grupos[q] ? [...grupos[q]].filter(([, l]) => l[0].adulto).flatMap(([, l]) => l) : []);
  // A capa que quase todos repetem não é foto do vídeo.
  const vezes = {};
  vod.forEach(t => { if (t.img) vezes[t.img] = (vezes[t.img] || 0) + 1; });
  const comum = Object.keys(vezes).find(k => vezes[k] > vod.length * .2) || '';
  // O mesmo estúdio escrito de jeitos diferentes ("First Anal Quest", "FirstAnalQuest") vira uma categoria só.
  const chave = e => e.replace(/^~/, '').toLowerCase().replace(/[^a-z0-9]/g, ''), nomeDe = {}, conta_ = {};
  const bruto = new Map(vod.map(t => { const e = estudio(t, comum), k = chave(e); conta_[k] = (conta_[k] || 0) + 1;
    if (!nomeDe[k] || nomeDe[k][0] === '~') nomeDe[k] = ESTUDIOS[k] || e; return [t, k]; }));
  const FIXAS = new Set(['Filmes', 'Outros', 'Gay', 'Trans']);
  const final = k => { const e = nomeDe[k]; if (FIXAS.has(e)) return e; if (conta_[k] < (e[0] === '~' ? 6 : 4)) return 'Outros'; return e[0] === '~' ? e[1].toUpperCase() + e.slice(2) : e; };
  const por = new Map();
  vod.forEach(t => { const e = final(bruto.get(t)); t.estudio = e; if (!por.has(e)) por.set(e, []); por.get(e).push(t); });
  const fim = e => e === 'Outros' ? 2 : e === 'Filmes' ? 1 : 0;
  const estudios = [...por].map(([nome, l]) => ({ nome, l: l.sort((a, b) => (b.quando || 0) - (a.quando || 0)), q: 'filme' }))
    .sort((a, b) => fim(a.nome) - fim(b.nome) || b.l.length - a.l.length);
  const cenas = vod.filter(t => t.estudio !== 'Filmes');
  const lanc = [...cenas].sort((a, b) => (b.quando || 0) - (a.quando || 0));
  // Destaque: o mais novo de cada estúdio, para variar.
  const ja = new Set(), destaques = [];
  for (const t of lanc) { if (destaques.length >= 6) break; if (!ja.has(t.estudio) && t.estudio !== 'Outros') { ja.add(t.estudio); destaques.push(t); } }
  return jaAdulto = { T, grupos: [...estudios, ...canais_], estudios, vod, lanc, destaques, comum, k4: cenas.filter(quatroK) };
}
const continuarAd = () => Object.keys(visto).sort((a, b) => visto[b].em - visto[a].em).map(id => porId[id]).filter(t => ehAdulto(t) && t.tipo !== 'canal');
const favoritosAd = () => [...Object.keys(lista).map(id => [id, lista[id]]), ...Object.keys(canaisFav).map(id => [id, canaisFav[id]])]
  .sort((a, b) => (b[1].em || 0) - (a[1].em || 0)).map(([id]) => porId[id]).filter(ehAdulto);
/** Do que a pessoa mais assiste aqui: outros títulos das categorias adultas que ela mais abre. */
function maisAssistidos(cont, b) {
  const peso = {};
  cont.forEach((t, i) => { peso[t.grupo] = (peso[t.grupo] || 0) + 1 + (cont.length - i) / cont.length; });
  const ja = new Set(cont.map(t => t.id)), filas = Object.keys(peso).sort((x, y) => peso[y] - peso[x])
    .map(g => (b.grupos.find(x => x.q !== 'canal' && x.l[0].grupo === g) || { l: [] }).l.filter(t => t.img && !ja.has(t.id)));
  const out = [];
  for (let v = 0; out.length < 24 && filas.some(f => f.length) && v < 40; v++) for (const f of filas) if (f.length && out.length < 24) out.push(f.shift());
  return out;
}

function paginaAdulto(parte = '', n) {
  document.title = 'Adulto | Europlay';
  if (!adulto) { location.replace('#/ajustes'); return; }
  const b = baseAdulto();
  if (!b.grupos.length) { tela.innerHTML = '<main class="pagina lista"><h1 class="forte">Adulto</h1><div class="vazio"><p>Sua lista não tem conteúdo adulto.</p></div></main>'; return; }
  const cont = continuarAd(), favs = favoritosAd();
  const menu = [['', icAd.casa, 'Início'], ['buscar', icAd.busca, 'Pesquisar'], ['continuar', icAd.relogio, 'Continuar assistindo'], ['favoritos', icAd.coracao, 'Favoritos'], ['4k', icAd.quatro, '4K'], ['categorias', icAd.grade, 'Categorias']];
  const ativo = parte === 'grupo' ? 'categorias' : parte;
  let corpoAd = '';
  if (parte === 'buscar') corpoAd = `<h1 class="ad-titulo">Pesquisar no Adulto</h1><input class="campo ad-procura" id="procura-ad" type="search" enterkeyhint="search" autocomplete="off" aria-label="Pesquisar no conteúdo adulto" placeholder="Pesquisar só no conteúdo adulto" value="${esc(procuraAdulto)}"><div id="achados-ad"></div>`;
  else if (parte === 'continuar') corpoAd = `<h1 class="ad-titulo">Continuar assistindo</h1>${cont.length ? `<div class="ad-grade">${cont.map(t => cartaoAd(t, true, true)).join('')}</div>` : '<div class="vazio"><p>O que você começar a ver aqui aparece nesta lista, só dentro da aba Adulto.</p></div>'}`;
  else if (parte === 'favoritos') corpoAd = `<h1 class="ad-titulo">Favoritos</h1>${favs.length ? gradeAd(favs, true) : '<div class="vazio"><p>Toque em “Minha lista” num vídeo adulto para guardar aqui. Os favoritos adultos ficam só nesta aba.</p></div>'}`;
  else if (parte === '4k') corpoAd = `<h1 class="ad-titulo">4K</h1>${b.k4.length ? '<div class="ad-grade" id="grade-ad"></div>' : '<div class="vazio"><p>Sua lista não tem vídeos adultos em 4K.</p></div>'}`;
  else if (parte === 'categorias') {
    const total = b.estudios.reduce((n, g) => n + g.l.length, 0), idx = new Map(b.grupos.map((g, i) => [g, i]));
    const cor = n => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
    const sigla = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const cat = (g, grande) => {
      const t = g.q === 'canal' ? null : g.l.find(x => fotosAd()[x.id]) || g.l[0], u = g.q === 'canal' ? g.l[0].img : t && (fotosAd()[t.id] || capaAd(t));
      return `<a class="ad-cat${grande ? ' grande' : ''}${u ? ' com-foto' : ''}" href="#/adulto/grupo/${idx.get(g)}" style="--h:${cor(g.nome)}"${!u && t ? ` data-foto="${t.id}"` : ''}>
        <span class="ad-cat-fundo">${u ? `<img class="${g.q === 'canal' ? 'ad-cat-logo' : 'ad-cat-img'}" src="${esc(u)}" alt="" loading="lazy">` : ''}<i class="ad-cat-sigla" aria-hidden="true">${esc(sigla(g.nome))}</i></span>
        <span class="ad-cat-texto"><b>${esc(g.nome)}</b><small>${quantos(g.l.length, g.q === 'canal' ? 'canal' : 'vídeo', g.q === 'canal' ? 'canais' : 'vídeos')}</small></span></a>`;
    };
    const FORA = new Set(['Outros', 'Filmes', 'Filmes adultos']);
    const top = b.estudios.filter(g => !FORA.has(g.nome)).slice(0, 8), resto = b.estudios.filter(g => !top.includes(g)).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    const canais_ = b.grupos.filter(g => g.q === 'canal');
    corpoAd = `<div class="ad-cats-cabeca"><h1 class="ad-titulo">Categorias</h1><p>${quantos(b.estudios.length, 'categoria', 'categorias')} · ${quantos(total, 'vídeo', 'vídeos')}</p></div>
      <section><h2 class="ad-sub">Estúdios mais completos</h2><div class="ad-cats grandes">${top.map(g => cat(g, true)).join('')}</div></section>
      ${canais_.length ? `<section><h2 class="ad-sub">Canais adultos ao vivo</h2><div class="ad-cats">${canais_.map(g => cat(g)).join('')}</div></section>` : ''}
      <section><h2 class="ad-sub">Todas de A a Z</h2><div class="ad-cats">${resto.map(g => cat(g)).join('')}</div></section>`;
  }
  else if (parte === 'grupo') { const g = b.grupos[+n] || b.grupos[0]; grupoAdulto = g.nome; corpoAd = `<h1 class="ad-titulo">${esc(g.nome)}</h1><div class="${g.q === 'canal' ? 'grade canais' : 'ad-grade'}" id="grade-ad"></div>`; }
  else if (parte === 'lancamentos') corpoAd = `<h1 class="ad-titulo">Lançamentos</h1><div class="ad-grade" id="grade-ad"></div>`;
  else {
    const banners = b.destaques, mais = cont.length ? maisAssistidos(cont, b) : [];
    const destaque = b.estudios.filter(g => g.nome !== 'Filmes' && g.nome !== 'Outros').map(g => g.l.find(t => !banners.includes(t))).filter(Boolean).slice(0, 24);
    corpoAd = `${banners.length ? `<section class="ad-banner" aria-label="Lançamentos"><div class="ad-cenas">${banners.map((t, i) => `<div class="ad-cena${i ? '' : ' vez'}" data-id="${t.id}">${fotosAd()[t.id] ? `<img class="ad-foto" src="${fotosAd()[t.id]}" alt="">` : capaAd(t) ? foto(t, i ? 'loading="lazy"' : '') : ''}</div>`).join('')}</div>
        <div class="ad-texto"><p class="ad-selo-lanc">Lançamentos</p><h1 class="forte"></h1><p class="ad-dados"></p><a class="bt cor" data-assiste-ad>${ic.play}<span>Assistir agora</span></a></div>
        <div class="ad-pontos">${banners.map((_, i) => `<button data-ponto="${i}" aria-label="Destaque ${i + 1}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div></section>` : ''}
      ${fileiraAd('Continuar assistindo', cont.slice(0, 20), cont.length > 20 && '#/adulto/continuar', true, true)}
      ${fileiraAd('Lançamentos', b.lanc.slice(0, 24), b.lanc.length > 24 && '#/adulto/lancamentos')}
      ${mais.length ? fileiraAd('Mais Assistidos', mais) : fileiraAd('Destaques', destaque, '#/adulto/categorias')}
      ${fileiraAd('Favoritos', favs.slice(0, 20), favs.length > 20 && '#/adulto/favoritos', false, true)}
      ${fileiraAd('4K', b.k4.filter(t => t.img).slice(0, 24), b.k4.length > 24 && '#/adulto/4k')}
      ${b.estudios.slice(0, 14).map((g, i) => g.nome === 'Outros' ? '' : fileiraAd(g.nome, g.l.slice(0, 18), g.l.length > 18 && `#/adulto/grupo/${i}`)).join('')}`;
  }
  tela.innerHTML = `<main class="pagina adulto-pg"><aside class="ad-lado">
      <div class="ad-selo"><b>18+</b><span><strong>Adulto</strong><small>Conteúdo exclusivo para maiores de 18 anos</small></span></div>
      <nav class="ad-menu" aria-label="Adulto">${menu.map(([h, i, nome]) => `<a href="#/adulto${h ? '/' + h : ''}"${h === ativo ? ' aria-current="page"' : ''}>${i}<span>${nome}</span></a>`).join('')}</nav></aside>
    <div class="ad-conteudo">${corpoAd}</div></main>`;
  const grade = $('#grade-ad');
  if (grade) {
    const l = parte === '4k' ? b.k4 : parte === 'lancamentos' ? b.lanc : (b.grupos[+n] || b.grupos[0]).l, ehCanal = parte === 'grupo' && (b.grupos[+n] || b.grupos[0]).q === 'canal';
    aosPoucos(grade, l, ehCanal ? canal : t => cartaoAd(t), 48);
  }
  const at = $('.ad-menu [aria-current]');
  if (at) at.parentNode.scrollLeft = at.offsetLeft - innerWidth / 3;
  if (!parte) bannerAdulto(b.destaques);
  olhaFotos($('.ad-conteudo'));
  if (parte === 'buscar') buscaAdulto();
}

/** Fotos de cenas tiradas dos próprios vídeos (guardadas no aparelho, as últimas 160). */
let fotosCache = null;
const fotosAd = () => fotosCache || (fotosCache = (() => { try { return JSON.parse(localStorage.getItem('ep_cenas') || '{}'); } catch (e) { return {}; } })());
// Servidor que não libera a leitura do vídeo (sem CORS): a foto fica desenhada na tela, só não dá para guardar.
// Aí guardamos o segundo da cena, e a mesma cena volta a ser desenhada na próxima visita.
let semCors = false;
const quadros = new Map();
const fotoDe = id => fotosAd()[id] || quadros.get(id);
let temposCache = null;
const temposAd = () => temposCache || (temposCache = (() => { try { return JSON.parse(localStorage.getItem('ep_cenas_t') || '{}'); } catch (e) { return {}; } })());
const guardaTempo = (t, s) => { const o = temposAd(); o[t.id] = Math.round(s); const ks = Object.keys(o); while (ks.length > 300) delete o[ks.shift()]; try { localStorage.setItem('ep_cenas_t', JSON.stringify(o)); } catch (e) {} };
const copia = c => { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); return n; };
/** Põe a foto (endereço ou desenho) no lugar da capa. */
function poeFoto(q, u, cls) {
  $$('img:not(.fica), canvas, .ad-espera', q).forEach(x => x.remove());
  if (typeof u === 'string') q.insertAdjacentHTML('afterbegin', `<img class="${cls}" src="${u}" alt="">`);
  else { const c = copia(u); c.className = cls; q.prepend(c); }
}
function fotoDoVideo(t, v) {
  const w = 360, c = document.createElement('canvas');
  c.width = w; c.height = Math.round(w * (v.videoHeight || 9) / (v.videoWidth || 16));
  try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); } catch (e) { return ''; }
  guardaTempo(t, v.currentTime);
  try {
    const u = c.toDataURL('image/jpeg', .68);
    guardaNoAparelho(t.id, u);
    sobeCapa(t, u);
    return u;
  } catch (e) { semCors = true; quadros.set(t.id, c); return c; }
}
function guardaNoAparelho(id, u) {
  const o = fotosAd();
  delete o[id]; o[id] = u;
  const ks = Object.keys(o);
  while (ks.length > 160) delete o[ks.shift()];
  for (let i = 0; i < 3; i++) { try { localStorage.setItem('ep_cenas', JSON.stringify(o)); break; } catch (e) { Object.keys(o).slice(0, 30).forEach(k => delete o[k]); } }
}
/** Capas tiradas das cenas ficam guardadas no banco: o que um aparelho já tirou chega pronto para todos os outros. */
const NUVEM_CAPAS = 'https://wznkbbmpqqgfhzlqoglf.supabase.co/rest/v1/rpc/', CHAVE_CAPAS = 'sb_publishable_JDFYqdJvkLMCs-TdzK4Gog_F2lVLzXO';
const chaveCapa = t => { const m = /^https?:\/\/([^/:]+)/.exec(enderecoDe(t)); return m ? m[1] + '/' + t.id : ''; };
const nuvem = (f, corpo) => fetch(NUVEM_CAPAS + f, { method: 'POST', headers: { apikey: CHAVE_CAPAS, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
function sobeCapa(t, u) { const k = chaveCapa(t); if (k && u.length < 70000) nuvem('capas_ad_poe', { cid: k, cfoto: u }).catch(() => {}); }
const pedidosNuvem = new Map(), jaPerguntou = new Set();
let esperaNuvem = 0, buscandoNuvem = 0;
/** Junta os vídeos sem capa que apareceram e pergunta ao banco de uma vez; a fila de fotos espera a resposta (no máximo 3 s). */
function perguntaNuvem(t) {
  if (!t || fotoDe(t.id) || jaPerguntou.has(t.id)) return;
  const k = chaveCapa(t);
  if (!k) return;
  jaPerguntou.add(t.id); pedidosNuvem.set(k, t);
  clearTimeout(esperaNuvem);
  esperaNuvem = setTimeout(async () => {
    const lote = new Map(pedidosNuvem); pedidosNuvem.clear();
    buscandoNuvem++;
    const solta = setTimeout(() => { buscandoNuvem = Math.max(0, buscandoNuvem - 1); proxFoto(); }, 3000);
    try {
      const r = await (await nuvem('capas_ad_le', { ids: [...lote.keys()] })).json();
      (Array.isArray(r) ? r : []).forEach(x => { const t = lote.get(x.id); if (t && x.foto) { guardaNoAparelho(t.id, x.foto); pintaCapa(t.id, x.foto); } });
    } catch (e) {}
    clearTimeout(solta);
    buscandoNuvem = Math.max(0, buscandoNuvem - 1);
    for (let i = filaFoto.length - 1; i >= 0; i--) { const [t, pronto] = filaFoto[i]; if (fotoDe(t.id)) { filaFoto.splice(i, 1); pronto(fotoDe(t.id)); } }
    proxFoto();
  }, 150);
}
/** Põe a capa que chegou do banco nos cartões e no destaque que ainda estão sem ela. */
function pintaCapa(id, u) {
  $$(`[data-cena="${id}"] .ad-quadro, [data-foto="${id}"] .ad-quadro`).forEach(q => { if (!$('img.ad-img, img.ad-foto, canvas', q)) { poeFoto(q, u, 'ad-img cheia'); q.parentNode.classList.add('com-foto'); } });
  $$(`.ad-cena[data-id="${id}"]`).forEach(c => { if (!$('img, canvas', c)) c.insertAdjacentHTML('afterbegin', `<img class="ad-foto" src="${u}" alt="">`); });
}
function guardaFoto(t, v, cena) {
  const u = fotoDoVideo(t, v);
  if (u) poeFoto(cena, u, 'ad-foto');
}
/** A cena da capa: a mesma da última vez, ou um ponto do meio do vídeo (fora da abertura e do fim). */
const pontoDaCapa = (t, v) => { const s = temposAd()[t.id]; return s && s < v.duration ? s : v.duration * (.3 + Math.random() * .35); };
/** Fila de fotos: um vídeo por vez (a lista limita as conexões) e só do que está na tela. */
const filaFoto = [];
let tirando = false;
/* Um vídeo por vez (a lista limita as conexões): com a janela do título aberta (site) ou a página do título (app),
   as fotos das capas e os trechos do destaque esperam, e a foto que estava sendo tirada solta a conexão na hora. */
let pausaJanela = false, pausaRota = false, largaFoto = null, esperaNativa = null;
const pausaAd = () => pausaJanela || pausaRota;
function soltaConexao() { pausaJanela = true; paraCenaAd(); apagaCartao(); if (largaFoto) largaFoto(); }
function retomaAd() { pausaJanela = false; setTimeout(proxFoto, 400); }
/** No app, o próprio Android tira a foto da cena: não depende da permissão (CORS) do servidor, e a capa vai para o banco. */
const fotoNativa = () => !!(window.Aparelho && Aparelho.capa);
function pedeFoto(t, pronto) {
  const ja = fotoDe(t.id);
  if (ja) return pronto(ja);
  if (!querPrevia() || filaFoto.some(f => f[0] === t && f[1] === pronto)) return;
  filaFoto.push([t, pronto]);
  proxFoto();
}
function proxFoto() {
  if (tirando || pausaAd() || buscandoNuvem || pedidosNuvem.size || !filaFoto.length || document.hidden) return;
  // As capas vêm antes: o destaque que está tocando trechos solta a conexão e volta depois (o cartão com o mouse em cima, não).
  if (cenaAd) { if (!(cartaoVivo && cartaoVivo.contains(cenaAd))) paraCenaAd(); return; }
  const [t, pronto] = filaFoto.shift();
  if (fotoDe(t.id)) { pronto(fotoDe(t.id)); return proxFoto(); }
  const url = enderecoDe(t);
  if (!url) return proxFoto();
  tirando = true;
  if (fotoNativa()) {
    let pronta = false;
    const fim = u => {
      if (pronta) return;
      pronta = true; clearTimeout(prazo); tirando = false; esperaNativa = null;
      if (u) { guardaNoAparelho(t.id, u); sobeCapa(t, u); pronto(u); }
      setTimeout(proxFoto, 120);
    };
    const prazo = setTimeout(() => fim(''), 25000);
    esperaNativa = { id: t.id, fim };
    const ped = montaPedido(t);
    try { Aparelho.capa(t.id, t.tipo, JSON.stringify(ped.itens[ped.i]), temposAd()[t.id] || -1); } catch (e) { fim(''); }
    return;
  }
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  if (!semCors) v.crossOrigin = 'anonymous';
  let feito = false, tentou = semCors;
  largaFoto = () => { filaFoto.unshift([t, pronto]); acaba(''); };
  const acaba = u => {
    if (feito) return;
    feito = true; clearTimeout(limite); largaFoto = null;
    v.removeAttribute('src'); v.load();
    tirando = false;
    if (u) pronto(u);
    setTimeout(proxFoto, 120);
  };
  const limite = setTimeout(() => acaba(''), 15000);
  v.addEventListener('loadedmetadata', () => { v.currentTime = isFinite(v.duration) && v.duration > 4 ? pontoDaCapa(t, v) : .5; });
  v.addEventListener('seeked', () => { const tira = () => acaba(fotoDoVideo(t, v)); if (v.readyState >= 2) tira(); else v.addEventListener('loadeddata', tira, { once: true }); }, { once: true });
  // Sem permissão de leitura o vídeo nem abre com crossOrigin: abre de novo sem, e a foto fica só desenhada.
  v.addEventListener('error', () => { if (feito) return; if (!tentou) { tentou = true; semCors = true; v.removeAttribute('crossorigin'); v.src = url; return; } acaba(''); });
  v.src = url;
}
/** Cartões sem foto própria pedem a foto de uma cena quando aparecem na tela. */
let olhoFoto = null, mudouFoto = null;
function olhaFotos(raiz) {
  filaFoto.length = 0;
  if (olhoFoto) olhoFoto.disconnect();
  if (mudouFoto) mudouFoto.disconnect();
  if (!raiz) return;
  olhoFoto = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, t = porId[el.dataset.foto];
    olhoFoto.unobserve(el);
    // Primeiro o banco de capas (não usa a conexão da lista); sem ela lá, tira a foto de uma cena (4K e todas as fileiras também).
    if (t) { perguntaNuvem(t); pedeFoto(t, u => { if (!el.isConnected) return; poeFoto($('.ad-quadro, .ad-cat-fundo', el) || el, u, el.matches('.ad-cat') ? 'ad-cat-img' : 'ad-img cheia'); el.classList.add('com-foto'); }); }
  }), { rootMargin: '400px' });
  const olha = r => $$('[data-foto]', r).forEach(x => olhoFoto.observe(x));
  olha(raiz);
  mudouFoto = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches('[data-foto]')) olhoFoto.observe(n); olha(n); } })));
  mudouFoto.observe(raiz, { childList: true, subtree: true });
}
/** Trechos do vídeo tocando mudos no destaque, pulando de cena em cena. Um vídeo por vez: a lista limita as conexões. */
let cenaAd = null;
function paraCenaAd() {
  if (!cenaAd) return;
  const v = cenaAd; cenaAd = null;
  clearInterval(v.pula);
  if (v.parentNode) v.parentNode.classList.remove('vivo');
  v.pause(); v.removeAttribute('src'); v.load(); v.remove();
  setTimeout(proxFoto, 200);   // a fila de fotos espera o destaque soltar a conexão
}
function enderecoDe(t) {
  if (!window.Aparelho || !Aparelho.endereco) return '';
  const p = montaPedido(t);
  try { return p ? Aparelho.endereco(t.tipo, JSON.stringify(p.itens[p.i])) || '' : ''; } catch (e) { return ''; }
}
function cenasAd(t, cena) {
  paraCenaAd();
  if (pausaAd() || !querPrevia() || document.hidden || !cena.isConnected) return;
  const url = enderecoDe(t);
  if (!url) return;
  const v = document.createElement('video');
  v.className = 'ad-video'; v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  if (!semCors) v.crossOrigin = 'anonymous';
  const pula = () => { if (isFinite(v.duration) && v.duration > 4) v.currentTime = v.duration * (.1 + Math.random() * .8); };
  let foto = !fotoDe(t.id), tentou = semCors;
  v.addEventListener('loadedmetadata', pula, { once: true });
  v.addEventListener('seeked', () => {
    if (!foto) return;
    const tira = () => { if (foto && cenaAd === v) { foto = false; guardaFoto(t, v, cena); } };
    if (v.readyState >= 2) tira(); else v.addEventListener('loadeddata', tira, { once: true });
  });
  v.addEventListener('playing', () => cena.classList.add('vivo'));
  v.addEventListener('error', () => {
    if (cenaAd !== v) return;
    if (!tentou) { tentou = semCors = true; v.removeAttribute('crossorigin'); v.src = url; v.play().catch(() => {}); }   // sem permissão de leitura: toca, e a foto fica só desenhada
    else paraCenaAd();
  });
  v.src = url;
  cena.append(v);
  cenaAd = v;
  v.play().catch(() => {});
  v.pula = setInterval(() => { if (!v.isConnected || document.hidden) return paraCenaAd(); pula(); }, 8000);
}
addEventListener('click', e => { if (cenaAd && e.target.closest('[data-toca], a[href^="#/titulo/"]')) paraCenaAd(); }, true);   // o vídeo de verdade vai abrir: solta a conexão
document.addEventListener('visibilitychange', () => { if (document.hidden) paraCenaAd(); });
/** Favoritos e Continuar: com o mouse ou o seletor em cima, o cartão toca trechos do vídeo (mudo). */
let cartaoVivo = null, esperaVivo = 0;
function acendeCartao(el) {
  if (el === cartaoVivo) return;
  apagaCartao();
  cartaoVivo = el;
  const t = porId[el.dataset.cena], q = $('.ad-quadro', el);
  if (!t || !q) return;
  const vai = () => {
    if (cartaoVivo !== el || !el.isConnected) return;
    if (tirando) { esperaVivo = setTimeout(vai, 500); return; }   // espera a foto que está sendo tirada soltar a conexão
    cenasAd(t, q);
  };
  esperaVivo = setTimeout(vai, 650);
}
function apagaCartao() {
  clearTimeout(esperaVivo);
  if (cartaoVivo && cenaAd && cartaoVivo.contains(cenaAd)) paraCenaAd();
  cartaoVivo = null;
}
document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-cena]'); if (el) acendeCartao(el); else if (cartaoVivo) apagaCartao(); });
document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-cena]'); if (el) acendeCartao(el); else if (cartaoVivo) apagaCartao(); });
document.documentElement.addEventListener('mouseleave', apagaCartao);

function bannerAdulto(l) {
  const area = $('.ad-banner');
  if (!area || !l.length) return;
  const h1 = $('h1', area), dd = $('.ad-dados', area), bt = $('[data-assiste-ad]', area);
  let troca = 0, desde = 0, espera = 0, tenta = 0;
  l.forEach(t => { if (!fotoDe(t.id)) perguntaNuvem(t); });
  const mostra = i => {
    paraCenaAd();
    clearTimeout(espera);
    giraAdulto = (i + l.length) % l.length;
    const t = l[giraAdulto], cena = $$('.ad-cena', area)[giraAdulto];
    $$('.ad-cena', area).forEach((c, k) => c.classList.toggle('vez', k === giraAdulto));
    $$('[data-ponto]', area).forEach((p, k) => p.toggleAttribute('aria-current', k === giraAdulto));
    h1.textContent = t.titulo;
    dd.innerHTML = [quatroK(t) ? '<span class="tec">4K</span>' : '', esc(t.estudio || t.grupo), t.det && t.det.dur ? minutos(t.det.dur) : ''].filter(Boolean).join(' <i>•</i> ');
    bt.href = '#/titulo/' + t.id;   // abre a janela do título (no PC) ou a página dele, como antes
    desde = Date.now(); tenta = 0;
    const comeca = () => { if (!area.isConnected || giraAdulto !== l.indexOf(t)) return; if (tirando || filaFoto.length || cartaoVivo || buscandoNuvem) { espera = setTimeout(comeca, 800); return; } tenta++; cenasAd(t, cena); };
    espera = setTimeout(comeca, 1200);
  };
  mostra(Math.min(giraAdulto, l.length - 1));
  // Com trechos tocando, cada destaque fica 24 s; só com a foto, 8 s. Parado com o mouse ou o seletor em cima, não troca.
  troca = setInterval(() => {
    if (!area.isConnected) { clearInterval(troca); clearTimeout(espera); paraCenaAd(); return; }
    if (area.matches(':hover') || area.contains(document.activeElement) || cartaoVivo) { desde = Date.now(); return; }
    if (Date.now() - desde > (cenaAd ? 24000 : 8000)) return mostra(giraAdulto + 1);
    // As capas tiraram o vídeo do destaque: com a fila vazia, ele volta a tocar.
    if (!cenaAd && tenta && tenta < 3 && !tirando && !filaFoto.length && !buscandoNuvem && Date.now() - desde > 1500) { tenta++; cenasAd(l[giraAdulto], $$('.ad-cena', area)[giraAdulto]); }
  }, 1000);
  area.addEventListener('click', e => { const p = e.target.closest('[data-ponto]'); if (p) { e.preventDefault(); mostra(+p.dataset.ponto); } });
  let x0 = null;
  area.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  area.addEventListener('touchend', e => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(d) > 45) mostra(giraAdulto + (d < 0 ? 1 : -1)); }, { passive: true });
}

/** Busca só no conteúdo adulto; a busca normal do app nunca acha adulto. */
function buscaAdulto() {
  const campo = $('#procura-ad'), alvo = $('#achados-ad');
  const acha = () => {
    if (!alvo.isConnected) return;
    const q = procuraAdulto.trim(), r = q ? Busca.procura(q, true) : null;
    if (!r) { const b = baseAdulto(); alvo.innerHTML = `<h2 class="ad-sub">Lançamentos</h2>${gradeAd(b.lanc.slice(0, 24))}`; return; }
    const { lista: l, canais: c, quis } = r;
    let html = quis ? `<p class="quis">Você quis dizer <button class="bt" data-quis-ad="${esc(quis)}">${esc(quis)}</button>?</p>` : '';
    if (l.length) html += `<h2 class="ad-sub">Vídeos</h2>${gradeAd(l.slice(0, 60).map(x => x.t))}`;
    if (c.length) html += `<h2 class="ad-sub">Canais</h2><div class="grade canais">${c.slice(0, 30).map(x => canal(x.t)).join('')}</div>`;
    if (!l.length && !c.length) html += Dados.simples(q).replace(/[^a-z0-9]/g, '').length < 3 ? '<div class="vazio"><p>Continue escrevendo…</p></div>' : `<div class="vazio"><p>Nada encontrado para “${esc(q)}” no conteúdo adulto.</p></div>`;
    alvo.innerHTML = html;
  };
  let demora;
  campo.oninput = () => { procuraAdulto = campo.value; clearTimeout(demora); demora = setTimeout(acha, 180); };
  campo.onkeydown = e => { if (e.key === 'Enter') campo.blur(); };
  tela.onclick = e => { const q = e.target.closest('[data-quis-ad]'); if (q) { procuraAdulto = campo.value = q.dataset.quisAd; acha(); } };
  acha();
  setTimeout(Busca.prepara, 60);
  if (!volteiAgora && !conta.tv) campo.focus();
}

function grupo(q, i) {
  const g = grupos[q] && [...grupos[q]][i];
  if (!g || !aparece(g[1][0])) return naoAchei();
  document.title = g[0] + ' | Europlay';
  tela.innerHTML = `<main class="pagina lista"><button class="voltar" data-voltar aria-label="Voltar">${ic.volta}</button><h1 class="forte">${esc(g[0])}</h1><p class="conta">${quantos(g[1].length, 'título', 'títulos')}</p><div class="grade"></div></main>`;
  aosPoucos($('.grade'), g[1], cartaz, 60);
}

// ------------------------------------------------------------------ busca que entende o que a pessoa quis escrever
/** Acha pelo começo das palavras ("até que a s" já traz "Até que a sorte nos separe"), por pedaço do nome
 *  e por erro de digitação ("mandagascar" acha "Madagascar" e pergunta "Você quis dizer…?").
 *  O índice (palavra -> títulos) é montado na primeira busca e vale até a lista mudar. */
const Busca = (() => {
  let feito = null;
  const LIXO = /\[[^\]]*\]|\((?:19|20)\d{2}\)|\(4k\)|\b4k\b|\bleg\b|\bdublado\b|\blegendado\b/g;
  const VAZIAS = new Set(['filme', 'filmes', 'serie', 'series', 'temporada', 'completo', 'completa', 'dublado', 'legendado', 'hd']);
  const palavras = s => Dados.simples(s).replace(LIXO, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  const copia = t => (/\[cam\]/.test(t.busca) ? 9 : 0) + (/\[l\]|\bleg\b/.test(t.busca) ? 3 : 0) + (/4k/.test(t.busca) ? 1 : 0);
  const chave = t => t.tipo + '|' + palavras(t.nome).join(' ') + '|' + t.limpo.ano;

  function monta() {
    const vocab = new Map(), ws = [];
    T.forEach((t, i) => {
      const w = palavras(t.nome);
      ws.push(w);
      for (const x of new Set(w)) { const l = vocab.get(x); if (l) l.push(i); else vocab.set(x, [i]); }
    });
    feito = { T, vocab, ws, lista: [...vocab.keys()] };
  }

  /** Quantas letras trocar, tirar, pôr ou inverter para ir de a até b; para de contar passando de max. */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p2 = null, p = [];
    for (let j = 0; j <= b.length; j++) p.push(j);
    for (let i = 1; i <= a.length; i++) {
      const c = [i];
      let menor = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c.push(v);
        if (v < menor) menor = v;
      }
      if (menor > max) return max + 1;
      p2 = p; p = c;
    }
    return p[b.length];
  }

  /** Para uma palavra digitada: cada palavra da lista que serve e quanto ela "custa" (0 = igual). */
  function custos(q, ultima) {
    const m = new Map(), n = q.length, lim = n <= 3 ? 0 : n <= 5 ? 1 : n <= 8 ? 2 : 3;
    for (const w of feito.lista) {
      let c;
      if (w === q) c = 0;
      else if (w.startsWith(q)) c = ultima ? .1 : .6;   // a última palavra ainda está sendo escrita
      else if (n >= 3 && w.includes(q)) c = 1;
      else if (lim && (w[0] === q[0] || w[1] === q[1] || w[0] === q[1])) {
        let d = dist(q, w, lim);
        if (ultima && d > 0 && w.length > n) for (const k of [n - 1, n, n + 1]) if (k > 2 && k < w.length) d = Math.min(d, dist(q, w.slice(0, k), lim));
        if (d <= lim) c = 2 + d;
      }
      if (c !== undefined) m.set(w, c);
    }
    return m;
  }

  function procura(texto, soAdulto) {
    if (!feito || feito.T !== T) monta();
    let Q = palavras(texto);
    if (Q.some(q => !VAZIAS.has(q))) Q = Q.filter(q => !VAZIAS.has(q));
    if (!Q.length) return null;
    const fim = /\s$/.test(texto), C = Q.map((q, i) => custos(q, i === Q.length - 1 && !fim)), frase = Q.join(' ');
    const postos = m => { let n = 0; for (const w of m.keys()) n += feito.vocab.get(w).length; return n; };
    const passa = (indices, folga) => {
      const melhor = new Map();
      for (const i of indices) {
        const t = T[i];
        if (soAdulto ? !t.adulto : !limpo(t)) continue;
        const ws = feito.ws[i];
        let soma = 0, falta = 0, torto = false;
        const troca = [];
        for (let k = 0; k < Q.length; k++) {
          let b = Infinity, bw = '';
          for (const w of ws) { const c = C[k].get(w); if (c !== undefined && c < b) { b = c; bw = w; } }
          if (b === Infinity) { if (++falta > folga) break; soma += 4; troca.push(Q[k]); continue; }
          soma += b;
          if (b >= 2) torto = true;
          troca.push(b >= 2 ? bw : Q[k]);
        }
        if (falta > folga) continue;
        const nome = ws.join(' ');
        let nota = soma + Math.max(0, ws.length - Q.length) * .12 + (t.img ? 0 : 1.5) + copia(t) * .15;
        if (nome.startsWith(frase)) nota -= 3; else if (nome.includes(frase)) nota -= 1.5;
        const k = chave(t), ja = melhor.get(k);
        if (!ja || nota < ja.nota) melhor.set(k, { t, nota, torto, troca });
      }
      return [...melhor.values()].sort((a, b) => a.nota - b.nota || b.t.nota - a.t.nota || (+b.t.limpo.ano || 0) - (+a.t.limpo.ano || 0));
    };
    // Começa pela palavra que aparece em menos títulos: é a que mais filtra.
    let s = 0;
    const tamanhos = C.map(postos);
    tamanhos.forEach((n, i) => { if (n < tamanhos[s]) s = i; });
    const daPalavra = k => { const u = new Set(); for (const w of C[k].keys()) for (const i of feito.vocab.get(w)) u.add(i); return u; };
    let r = passa(daPalavra(s), 0), relaxado = false;
    if (!r.length && Q.length >= 2) {
      const u = new Set();
      C.forEach((_, k) => { for (const i of daPalavra(k)) u.add(i); });
      r = passa(u, 1);
      relaxado = r.length > 0;
    }
    const lista = r.filter(x => x.t.tipo !== 'canal'), canais = r.filter(x => x.t.tipo === 'canal');
    const forte = r.some(x => !x.torto), quis = !forte && r.length && !relaxado ? r[0].troca.join(' ') : '';
    return { lista, canais, quis: quis && quis !== frase ? quis : '', relaxado };
  }

  // O que a pessoa abriu pela busca vira recomendação: outros títulos das mesmas categorias.
  const buscas = () => guardado.le('buscas').l || [];
  function lembra(q, id) {
    const l = buscas().filter(x => x.id !== id);
    l.unshift({ q, id, em: Date.now() });
    guardado.grava('buscas', { l: l.slice(0, 30) });
  }
  function recomenda(n = 18) {
    const base = [...new Set(buscas().map(x => porId[x.id]).filter(t => t && limpo(t) && t.tipo !== 'canal'))].slice(0, 8);
    const ja = new Set(base.map(chave)), out = [];
    const filas = base.map(t => (grupos[t.tipo].get(t.grupo) || []).filter(o => o.img && limpo(o)).sort((a, b) => b.nota - a.nota || b.quando - a.quando));
    for (let volta = 0; out.length < n && volta < 60 && filas.some(f => f.length); volta++)
      for (const f of filas) {
        while (f.length) { const o = f.shift(), k = chave(o); if (!ja.has(k)) { ja.add(k); out.push(o); break; } }
        if (out.length >= n) break;
      }
    return out;
  }
  const recentes = () => [...new Set(buscas().map(x => x.q))].slice(0, 5);
  const prepara = () => { if (T.length && (!feito || feito.T !== T)) monta(); };
  return { procura, lembra, recomenda, recentes, prepara };
})();

let procura = '', escreveBusca = null;
const TECLADO = 'abcdefghijklmnopqrstuvwxyz1234567890';
function buscar() {
  document.title = 'Buscar | Europlay';
  const proprio = !!conta.tv;   // só a TV usa o teclado do app; celular e computador usam o teclado do aparelho
  tela.innerHTML = `<main class="pagina lista busca ${proprio ? 'com-teclado' : ''}"><h1 class="forte">Buscar</h1>
    <div class="lado-busca">${proprio ? `<div class="escrito" aria-live="polite"><span></span><i></i></div>
      <div class="teclado" role="group" aria-label="Teclado">${[...TECLADO].map(c => `<button class="tecla" data-tecla="${c}">${c}</button>`).join('')}
        <button class="tecla larga" data-tecla=" " aria-label="Espaço">${ic.espaco}</button><button class="tecla larga" data-apaga aria-label="Apagar">${ic.apaga}</button><button class="tecla larga" data-limpa>Limpar</button></div>`
      : `<input class="campo" id="procura" type="search" enterkeyhint="search" autocomplete="off" aria-label="Buscar canal, filme ou série" placeholder="Canal, filme ou série" value="${esc(procura)}">`}
      <div class="sugestoes"></div></div>
    <div id="achados"></div></main>`;
  const campo = $('#procura'), escrito = $('.escrito span');
  const secao = (n, l, c = '') => `<section class="achado"><h2>${n}</h2><div class="grade ${c}">${l.map(cartaz).join('')}</div></section>`;
  const emAlta = () => { const l = T.length ? escolhas(PAGINAS['']) : { novos: [] }; return [...new Set([...(l.alta || []), ...l.novos])].slice(0, 14); };
  const acha = () => {
    const alvo = $('#achados'), sug = $('.sugestoes');
    if (!alvo || atual !== '#/buscar') return;   // saiu da busca antes de a procura rodar
    const r = procura.trim() ? Busca.procura(procura) : null;
    if (!r) {
      const rec = Busca.recomenda(), alta = emAlta(), rs = Busca.recentes();
      sug.innerHTML = rs.length ? `<h3>Buscas recentes</h3>${rs.map(q => `<button class="sugestao" data-quis="${esc(q)}">${esc(q)}</button>`).join('')}` : '';
      alvo.innerHTML = (rec.length ? secao('Recomendações a partir das suas buscas', rec) : '') + (alta.length ? secao('Em alta e novidades', alta) : '');
      return;
    }
    const { lista, canais, quis, relaxado } = r, nome = esc(procura.trim());
    sug.innerHTML = lista.length ? `<h3>Sugestões</h3>${lista.slice(0, 6).map(x => `<a class="sugestao" href="#/titulo/${x.t.id}">${esc(x.t.titulo)}</a>`).join('')}` : '';
    let html = quis ? `<p class="quis">Você quis dizer <button class="bt" data-quis="${esc(quis)}">${esc(quis)}</button>?</p>` : '';
    if (relaxado || (!lista.length && !canais.length)) {
      if (Dados.simples(procura).replace(/[^a-z0-9]/g, '').length < 3) html += '<div class="vazio"><p>Continue escrevendo…</p></div>';
      else html += `<div class="vazio indisponivel"><h2>“${nome}” não está disponível no Europlay</h2><p>Fale com o suporte para verificar.</p></div>`;
    }
    if (lista.length) html += secao(relaxado ? 'Parecidos com a sua busca' : 'Filmes e séries', lista.slice(0, 40).map(x => x.t));
    if (canais.length) html += secao('Canais', canais.slice(0, 30).map(x => x.t), 'canais');
    if (!lista.length && !canais.length) { const alta = emAlta(); if (alta.length) html += secao('Talvez você goste', alta); }
    alvo.innerHTML = html;
  };
  let demora;
  const mostra = () => { if (escrito) escrito.textContent = procura; };
  escreveBusca = v => {
    procura = v.replace(/^\s+/, '').replace(/\s{2,}/g, ' ').slice(0, 60);
    mostra();
    clearTimeout(demora);
    demora = setTimeout(acha, 150);
  };
  tela.onclick = e => {
    const k = e.target.closest('[data-tecla]'), q = e.target.closest('[data-quis]'), a = e.target.closest('a[href^="#/titulo/"]');
    if (k) escreveBusca(procura + k.dataset.tecla);
    else if (e.target.closest('[data-apaga]')) escreveBusca(procura.slice(0, -1));
    else if (e.target.closest('[data-limpa]')) escreveBusca('');
    else if (q) { escreveBusca(q.dataset.quis); if (campo) campo.value = procura; }
    else if (a && procura.trim()) Busca.lembra(procura.trim(), a.getAttribute('href').split('/')[2]);
  };
  if (campo) {
    campo.oninput = () => { procura = campo.value; clearTimeout(demora); demora = setTimeout(acha, 180); };
    campo.onkeydown = e => { if (e.key === 'Enter') campo.blur(); };
  }
  mostra();
  acha();
  setTimeout(Busca.prepara, 60);   // o índice fica pronto enquanto a pessoa escolhe a primeira letra
  if (campo && !volteiAgora) campo.focus();
}
// Teclado de verdade (computador, BlueStacks, controle com letras) também escreve no teclado do app.
addEventListener('keydown', e => {
  if (atual !== '#/buscar' || !$('.teclado') || !escreveBusca || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key.length === 1 && /[\p{L}\p{N} ]/u.test(e.key)) { e.preventDefault(); escreveBusca(procura + e.key); }
  else if (e.key === 'Backspace' && procura) { e.preventDefault(); escreveBusca(procura.slice(0, -1)); }
});

// ------------------------------------------------------------------ minha lista e ajustes
function minhaLista() {
  document.title = 'Minha lista | Europlay';
  const l = recentes(lista);
  tela.innerHTML = `<main class="pagina lista"><h1 class="forte">Minha lista</h1>${l.length
    ? `<div class="grade">${l.map(cartaz).join('')}</div>`
    : `<div class="vazio"><p>Escolha “Adicionar à Minha lista” na página de um filme ou série para guardar aqui o que quer ver depois.</p>
       <a class="bt cor" href="#/">Escolher um título</a></div>`}</main>`;
}

function ajustes() {
  document.title = 'Ajustes | Europlay';
  const n = q => T.filter(t => t.tipo === q).length, previa = guardado.le('ajustes').previa || 'auto';
  const linhas = l => `<dl class="ficha-conta">${l.filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  tela.innerHTML = `<main class="pagina lista ajustes"><h1 class="forte">Ajustes</h1>
    <section><h2>Perfil</h2><p>Você está em <strong>${esc(conta.perfil || 'Europlay')}</strong>.</p>
      <div class="acoes"><button class="bt" data-perfis>Trocar de perfil</button></div></section>
    <section><h2>Sua lista</h2>
      ${linhas([['Nome', conta.lista], ['Válida até', conta.validade], ['Telas ao mesmo tempo', conta.telas]])}
      <p class="conta">${[quantos(n('canal'), 'canal', 'canais'), quantos(n('filme'), 'filme', 'filmes'), quantos(n('serie'), 'série', 'séries')].join(', ')}.</p>
      <div class="acoes"><button class="bt cor" data-abre="recarrega">Atualizar lista</button><button class="bt" data-abre="troca">Trocar de lista</button></div></section>
    <section><h2>Prévia em vídeo</h2><p>Na página de um filme ou série, o vídeo começa a tocar atrás do texto. Ao apertar Assistir, ele continua em tela cheia de onde estava.</p>
      <div class="acoes">${[['auto', 'Ligada'], ['nao', 'Desligada']].map(([k, x]) => `<button class="bt" data-previa="${k}" aria-pressed="${k === (previa === 'nao' ? 'nao' : 'auto')}">${x}</button>`).join('')}</div></section>
    <section><h2>Guia de canais</h2><p>Programação, reprise e o player original para os canais ao vivo.</p>
      <div class="acoes"><button class="bt" data-abre="guia">Abrir o guia completo</button></div></section>
    ${T.some(t => t.adulto) ? `<section><h2>Conteúdo adulto</h2>${adulto ? '<p>A aba Adulto está liberada neste perfil e aparece no menu de cima.</p><div class="acoes"><button class="bt" data-esconde>Esconder a aba Adulto</button></div>'
      : `<p>Os canais adultos ficam numa aba própria, escondida até ser liberada com a senha.</p><form id="libera"><label for="senha">Senha</label><input class="campo" id="senha" type="password" inputmode="numeric" autocomplete="off">
        <div class="acoes"><button class="bt">Liberar a aba Adulto</button></div></form><p class="erro" role="alert" hidden>Senha errada.</p>`}</section>` : ''}
    <section><h2>Configurações do app</h2><p>Idioma, player, formato dos canais, senha dos pais e categorias escondidas.</p>
      <div class="acoes"><button class="bt" data-abre="configura">Abrir configurações</button></div></section>
    <section><h2>Este aparelho</h2>${linhas([['Endereço MAC', conta.mac], ['Chave', conta.chave], ['Licença até', conta.licenca], ['Versão', conta.versao]])}
      <div class="acoes"><button class="bt" data-atualiza>Procurar atualização</button></div></section></main>`;
  const f = $('#libera');
  if (f) f.onsubmit = e => {
    e.preventDefault();
    const senha = $('#senha').value;
    if (senha !== '0000' && !Aparelho.confereSenha(senha)) { $('.erro').hidden = false; $('#senha').select(); return; }
    poeAdulto(true);
    refaz();
    aviso('Aba Adulto liberada no menu');
  };
  tela.onclick = e => {
    const p = e.target.closest('[data-previa]');
    if (e.target.closest('[data-atualiza]')) { if (Aparelho.procuraAtualizacao) Aparelho.procuraAtualizacao(); else aviso('Atualização só no aparelho'); }
    else if (e.target.closest('[data-esconde]')) { poeAdulto(false); refaz(); aviso('Aba Adulto escondida'); }
    else if (p) { const o = guardado.le('ajustes'); o.previa = p.dataset.previa; guardado.grava('ajustes', o); refaz(); }
  };
}

// ------------------------------------------------------------------ vídeo
let tocado = null;
/** O que o player precisa saber. null: a série não tem episódios (ou ainda não chegaram). */
function montaPedido(t, qual) {
  const um = o => ({ n: o.titulo, nome: o.nome, id: o.num, x: o.ext, u: o.url }), fala = guardado.le('idioma'), d = t.det || {};
  const p = { tipo: t.tipo, nome: t.nome, grupo: t.grupo, adulto: t.adulto, id: t.id, naLista: !!(t.tipo === 'canal' ? canaisFav[t.id] : lista[t.id]), i: 0, pos: 0, sinopse: d.sinopse || '', tmdb: d.tmdb || '', audio: fala.audio || 'pt', legenda: fala.legenda || 'pt' };
  if (t.tipo === 'canal') {
    // O player troca de canal sozinho: leva os vizinhos do mesmo grupo.
    const g = grupos.canal.get(t.grupo) || [t], onde = Math.max(0, g.indexOf(t)), de = Math.max(0, onde - 250);
    p.itens = g.slice(de, de + 500).map(um);
    p.i = onde - de;
  } else if (t.tipo === 'filme') {
    p.itens = [um(t)];
    p.pos = visto[t.id] ? visto[t.id].seg : 0;
  } else {
    if (!d.episodios || !d.episodios.length) return null;
    const e = d.episodios[qual] || paradaEm(t) || d.episodios[0];
    p.itens = d.episodios.map(x => ({ n: `${t.titulo}: ${sigla(x)}`, id: x.id, x: x.x, u: x.u, s: x.s, e: x.e, k: x.k, t: x.t, tn: x.tn, temp: x.temp, num: x.num }));
    p.i = d.episodios.indexOf(e);
    p.pos = e.pos || 0;
  }
  return p;
}
async function toca(t, qual, doZero, calmo) {
  if (t.tipo === 'serie' && !t.det) {
    aviso('Buscando os episódios…', true);
    await Dados.detalhe(t);
    aviso('');
  }
  const p = montaPedido(t, qual);
  if (!p) { aviso(t.det ? 'Esta série ainda não tem episódios' : 'O servidor não respondeu com os episódios'); return; }
  if (doZero) p.pos = 0;
  p.zero = !!doZero;
  p.calmo = !!calmo;   // entrou sozinho depois de parado: o player abre sem os controles
  p.daPrevia = !!previaChave;   // se não for o mesmo vídeo, o servidor pode demorar a soltar o acesso da prévia
  if (t.tipo !== 'canal') guardado.agora('ordem', 'v' + t.id);
  paraClipe();
  clearTimeout(relogioPrevia);   // o aparelho decide: passa a prévia para a tela cheia ou a desliga
  clearTimeout(relogioCalma);
  previaChave = '';
  corpo.classList.remove('previa', 'so-filme');
  tocado = t;
  Aparelho.toca(JSON.stringify(p));
}

// ------------------------------------------------------------------ respostas do aparelho
let primeiras, minhas = 0, ultimas = '';
const esperaMarcas = new Promise(ok => { primeiras = ok; });
window.doAparelho = (oque, r) => {
  if (oque === 'tv') { marcaTv(r); return; }
  if (oque === 'detalhe') Dados.chegou(r);
  else if (oque === 'epg') chegouEpg(r);
  else if (oque === 'favorito') { const t = r && porId[r.id]; if (t) { favorita(t, !!r.sim); $$(`[data-lista="${t.id}"], [data-lista-pc="${t.id}"]`).forEach(b => b.setAttribute('aria-pressed', !!r.sim)); } }   // o + do player do app
  else if (oque === 'capa') { if (esperaNativa && r && esperaNativa.id === r.id) esperaNativa.fim(r.foto || ''); }
  else if (oque === 'recarregou') { if (r) location.reload(); else aviso(''); }
  else if (oque === 'clipe') { if (clipeItem) { if (r === -1) paraClipe(); else clipeItem.classList.toggle('rodando', !!r); } }
  else if (oque === 'previa') { corpo.classList.toggle('previa', !!r && /^#\/titulo\/[^/]+$/.test(atual)); if (!r) { previaChave = ''; corpo.classList.remove('so-filme'); } calma(); }
  else if (oque === 'marcas') {
    if (primeiras) { primeiras(r); primeiras = null; return; }
    const novas = JSON.stringify(r), mudou = novas !== ultimas, t = tocado;
    ultimas = novas;
    usaMarcas(r);
    if (minhas) { minhas--; return; }   // resposta do próprio toque: a tela já mostrou
    tocado = null;
    if (!mudou || !pronto) return;
    refaz();
    // Voltou de uma série: os episódios mostram até onde cada um foi visto.
    if (t && t.tipo === 'serie') Dados.detalhe(t, true).then(() => { if (/^#\/(titulo\/.*|series)?$/.test(atual)) refaz(); });
  }
};

function favorita(t, sim) {
  const onde = t.tipo === 'canal' ? canaisFav : lista;
  if (sim) onde[t.id] = { em: Date.now() }; else delete onde[t.id];
  if (sim && t.tipo !== 'canal') guardado.agora('ordem', 'l' + t.id);
  if (sim && t.adulto && t.tipo !== 'canal' && !fotoDe(t.id)) setTimeout(() => pedeFoto(t, () => {}), 1500);   // a capa do favorito: foto de uma cena do vídeo
  minhas++;
  Aparelho.favorito(t.tipo, t.nome, sim);
}

// ------------------------------------------------------------------ navegação
let volteiAgora = false, pronto = false, passos = 0;   // passos: em que tela do histórico estamos (1 = primeira)
const alturas = {}, focos = {};
let atual = '';

/** Troca a tela atual sem criar outra no histórico. */
function troca(hash) { history.replaceState({ n: passos }, '', hash); rota(false); }
function sair() { if (passos > 1) history.back(); else troca('#/'); }

/** Como achar de novo o item em foco depois que a tela for redesenhada. */
function seletor(a) {
  const s = [...a.attributes].filter(x => /^(data-(?!zona|chave|vez)|href$)/.test(x.name)).map(x => `[${x.name}=${JSON.stringify(x.value)}]`).join(''), f = a.closest('[data-f]');
  return s && (f ? `[data-f=${JSON.stringify(f.dataset.f)}] ` : '') + s;
}

function poeAdulto(v) { const o = guardado.le('ajustes'); o.adulto = v; guardado.grava('ajustes', o); adulto = v; menuAdulto(); }
function menuAdulto() { const a = $('.menu a[href="#/adulto"]'); if (a) a.hidden = !(adulto && T.some(t => t.adulto)); }

function rota(volta) {
  pausaRota = /^#\/titulo\//.test(location.hash || '');   // a página do título toca o filme: as capas esperam
  adulto = !!guardado.le('ajustes').adulto;   // cada perfil tem o seu
  menuAdulto();
  clearInterval(gira);
  paraClipe();
  if (previaChave !== (location.hash || '#/')) paraPrevia();   // redesenhar a mesma página não recomeça o vídeo
  trocaBanner = null;
  if (olho) olho.disconnect();
  const a = document.activeElement;
  if (atual) focos[atual] = tela.contains(a) ? seletor(a) : '';
  volteiAgora = volta;
  tela.onclick = null;
  paraCenaAd();
  filaFoto.length = 0;
  atual = location.hash || '#/';
  const [, r = '', id, n] = atual.split('/');
  corpo.classList.toggle('sem-topo', r === 'titulo' || r === 'grupo');
  corpo.classList.toggle('na-casa', r in PAGINAS);
  $$('.menu a, .baixo a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#/' + r));
  corpo.dataset.r = r;
  $('.onde').textContent = { '': 'Início', series: 'Séries', filmes: 'Filmes', adulto: 'Adulto', aovivo: 'Canais ao vivo', lista: 'Minha lista', buscar: 'Buscar', ajustes: 'Meu Europlay' }[r] || '';
  const m = $('.menu [aria-current]');
  if (m) m.parentNode.scrollLeft = m.offsetLeft - innerWidth / 3;
  if (r === 'titulo') titulo(id, n);
  else if (r === 'lista') minhaLista();
  else if (r === 'aovivo') aoVivo();
  else if (r === 'adulto') paginaAdulto(id, n);
  else if (r === 'grupo') grupo(id, n);
  else if (r === 'buscar') buscar();
  else if (r === 'ajustes') ajustes();
  else inicio(r in PAGINAS ? r : '');
  scrollTo(0, volta ? alturas[atual] || 0 : 0);
  // Com controle remoto sempre há algo em foco: o mesmo de antes, ou o botão principal da tela.
  const no = document.activeElement;
  if (teclas && !no.matches('input') && (!no.closest('header') || corpo.classList.contains('sem-topo'))) {
    const alvo = volta && focos[atual] && $(focos[atual], tela) || primeiro();
    if (alvo) { chegando = true; alvo.focus({ preventScroll: true }); chegando = false; }
  }
  noMenu();
  rolou();
}
let chegando = false;
const primeiro = () => $('.banner .bt', tela) || $('.principal', tela) || $('.folha [aria-pressed=true]', tela) || $('.lado a, .lado button', tela) || $('main a, main button:not(.voltar)', tela) || $('.menu [aria-current]') || $('.menu a');

/** Desenha a mesma tela com os dados novos, sem perder o lugar nem o foco. */
function refaz() {
  if (atual === '#/buscar') return;   // refazer apagaria o teclado aberto; os achados não mudam
  const lados = {}, rolagens = $$('.lado,.lista-acoes', tela).map(x => x.scrollTop), a = document.activeElement, s = !teclas && tela.contains(a) && seletor(a);
  $$('.fileira', tela).forEach(f => { lados[f.dataset.f] = $('.trilho', f).scrollLeft; });
  alturas[atual] = scrollY;
  rota(true);
  $$('.fileira', tela).forEach(f => { if (lados[f.dataset.f] && !f.classList.contains('viva')) $('.trilho', f).scrollLeft = lados[f.dataset.f]; });
  $$('.lado,.lista-acoes', tela).forEach((x, i) => { x.scrollTop = rolagens[i] || 0; });
  if (s && $(s, tela)) $(s, tela).focus({ preventScroll: true });
}

// Tela nova ainda não tem marca no histórico; se já tem, a pessoa voltou para ela.
function chegou() {
  if (!pronto) return;
  const marca = history.state && history.state.n;
  if (marca) passos = marca; else history.replaceState({ n: ++passos }, '');
  rota(!!marca);
}
addEventListener('hashchange', chegou);

// Transmitir para a TV, na barra de cima (celular e navegador; na TV não faz sentido).
const btTv = $('.topo [data-tv]');
function marcaTv(nome) {
  btTv.classList.toggle('ligada', !!nome);
  btTv.setAttribute('aria-label', nome ? 'Transmitindo para ' + nome : 'Transmitir para a TV');
}
if (Aparelho.escolheTv && !conta.tv) { btTv.hidden = false; marcaTv(Aparelho.tvEscolhida ? Aparelho.tvEscolhida() : ''); }

/* A barra de cima fica preta assim que a página desce (no celular em pé, logo no começo). */
const rolou = () => {
  corpo.classList.toggle('desceu', scrollY > (deitado() ? innerHeight * .3 : 8) || !$('.banner'));
  alturas[atual] = scrollY;
};
addEventListener('scroll', rolou, { passive: true });
addEventListener('resize', () => { if (corpo.classList.contains('previa') && !deitado()) paraPrevia(); });

document.addEventListener('click', e => {
  mexeu = Date.now();
  const resumo = e.target.closest('.titulo .resumo');
  if (resumo) resumo.classList.toggle('aberto');
  const l = e.target.closest('[data-toca]');
  if (l) {
    e.preventDefault();
    const t = porId[l.dataset.toca];
    if (t.tipo === 'canal' && escolhendo && atual === '#/aovivo') {
      const sim = !canaisFav[t.id];
      favorita(t, sim);
      if (sim) $('.quadro', l).insertAdjacentHTML('beforeend', ic.estrela); else $('.estrela', l).remove();
    } else toca(t, l.dataset.ep, 'zero' in l.dataset);
    return;
  }
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if ('tv' in d && b.matches('.bt-tv')) Aparelho.escolheTv();
  else if ('voltar' in d) sair();
  else if ('perfis' in d) Aparelho.perfis();
  else if (d.abre) {
    if (d.abre === 'recarrega') aviso('Atualizando a lista. Listas grandes podem levar alguns minutos.', true);
    Aparelho.abre(d.abre);
  } else if (d.lista) {
    const sim = !lista[d.lista];
    favorita(porId[d.lista], sim);
    b.setAttribute('aria-pressed', sim);
    $('svg', b).outerHTML = sim ? ic.feito : ic.mais;
    $('span', b).textContent = sim ? 'Na Minha lista' : 'Adicionar à Minha lista';
    aviso(sim ? 'Guardado na sua lista' : 'Tirado da sua lista');
  } else if (d.gosto) {
    const o = guardado.le('gosto'), novo = gostoDe(d.gosto) === d.k ? '' : d.k;
    if (novo) o[d.gosto] = novo; else delete o[d.gosto];
    guardado.grava('gosto', o);
    $$('[data-gosto]', tela).forEach(x => x.setAttribute('aria-pressed', x.dataset.k === novo));
  } else if (d.esquece) {
    const t = porId[d.esquece];
    delete visto[t.id];
    minhas++;
    Aparelho.esquece(t.tipo, t.nome);
    refaz();
    aviso('Tirado de Continuar assistindo');
  } else if (d.trailer) Aparelho.trailer(d.trailer);
  else if (d.manda) Aparelho.compartilha(`Veja “${porId[d.manda].titulo}” no Europlay`);
});

// Imagem que não carregou some e deixa o fundo liso, sem o ícone de figura quebrada. A larga dá lugar ao cartaz.
document.addEventListener('error', e => {
  const i = e.target;
  if (i.tagName !== 'IMG') return;
  if (i.dataset.de) {
    const t = porId[i.dataset.de];
    t.det.fundo = '';
    i.outerHTML = foto(t);
    return;
  }
  i.style.visibility = 'hidden';
  const c = i.closest('.da-lista, .canal, .item');
  if (c && !i.closest('.cena')) c.classList.add('sem-foto');
}, true);

// ------------------------------------------------------------------ controle remoto
const setas = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const noMenu = () => corpo.classList.toggle('no-menu', teclas && !!document.activeElement.closest('header'));
document.addEventListener('focusin', e => {
  noMenu();
  if (!teclas) return;
  const a = e.target;
  if (a.matches('.item')) acende(a, chegando);
  else if (!a.closest('.tv')) {
    apaga();
    if (a.closest('.banner,header') && !chegando) scrollTo({ top: 0, behavior: 'smooth' });
    if (a.dataset.parte) { const p = $('#p-' + a.dataset.parte); if (p) p.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
});
addEventListener('pointerdown', () => { mexeu = Date.now(); modo(false); corpo.classList.remove('no-menu'); }, true);
// Mexer o mouse de verdade (não o evento que a rolagem gera) já volta ao modo mouse, sem precisar clicar.
let andou = 0;
addEventListener('pointermove', e => {
  if (!teclas || conta.tv || e.pointerType !== 'mouse') return;
  andou += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
  if (andou > 24) { andou = 0; modo(false); corpo.classList.remove('no-menu'); }
}, { passive: true });

const foca = x => { if (x) x.focus({ preventScroll: true }); };
/** Entra numa faixa da tela: no menu, no item atual; na fileira, onde a pessoa tinha parado. */
function entra(z) {
  if (z.matches('header')) foca($('.menu [aria-current]') || $('.menu a'));
  else if (z.matches('.fileira')) foca($$('.item', z)[+z.dataset.vez || 0]);
  else foca($('.bt', z));
}
addEventListener('keydown', e => {
  mexeu = Date.now();
  const s = setas[e.key], eu = document.activeElement;
  if (!s) { if (e.key === 'Enter') modo(true); return; }
  if (eu && eu.tagName === 'INPUT' && s[0]) return;
  const vinha = teclas;
  modo(true);
  e.preventDefault();
  if (!eu || eu === corpo) return foca(primeiro());
  if (!vinha && eu.matches('.item')) return acende(eu);
  const zona = eu.closest('[data-zona]');
  if (zona && s[1]) {
    const zonas = $$('[data-zona]').filter(z => z.offsetHeight), z = zonas[zonas.indexOf(zona) + s[1]];
    if (z) return entra(z);
    if (zona.matches('header') && s[1] > 0) return foca($('main input, main a, main button:not(.voltar)', tela));
    return;
  }
  if (zona) {
    const l = $$(zona.matches('.fileira') ? '.item' : zona.matches('header') ? '.eu,.menu a' : '.bt', zona).filter(x => x.offsetWidth), n = l.indexOf(eu) + s[0];   // só o que aparece nesta tela
    if (l[n]) { foca(l[n]); if (zona.matches('header')) l[n].scrollIntoView({ block: 'nearest', inline: 'center' }); }
    else if (zona.matches('.banner') && trocaBanner) trocaBanner(s[0]);
    return;
  }
  // Nas outras telas, as setas levam ao item mais próximo naquela direção.
  const a = eu.getBoundingClientRect(), cx = a.left + a.width / 2, cy = a.top + a.height / 2;
  let melhor, menor = Infinity;
  for (const x of $$('a[href],button,input', tela)) {
    if (x === eu || !x.offsetWidth) continue;
    const b = x.getBoundingClientRect(), dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - cy;
    // Distância entre as bordas na direção da seta; o desvio lateral pesa mais.
    const frente = s[0] ? (s[0] > 0 ? b.left - a.right : a.left - b.right) : (s[1] > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (frente < -4 || (s[0] ? dx * s[0] : dy * s[1]) <= 0) continue;
    const lado = s[0] ? Math.max(0, Math.abs(dy) - (a.height + b.height) / 2) * 6 + Math.abs(dy) * .3
      : Math.max(0, Math.abs(dx) - (a.width + b.width) / 2) * .4 + Math.abs(dx) * .05;
    const nota = Math.max(0, frente) * (s[0] ? 1 : 3) + lado;
    if (nota < menor) { menor = nota; melhor = x; }
  }
  if (!melhor) { if (s[1] < 0 && !corpo.classList.contains('sem-topo')) entra($('.topo')); return; }
  foca(melhor);
  if (!melhor.dataset.parte) melhor.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
});

(async () => {
  $('.eu').setAttribute('aria-label', 'Trocar de perfil. Perfil atual: ' + (conta.perfil || ''));
  tela.innerHTML = '<div class="abrindo" role="status" aria-label="Abrindo sua lista"><i></i></div>';
  Aparelho.marcas();
  try {
    ({ T, porId, porNome, grupos } = await Dados.abre());
    const m = await esperaMarcas;
    ultimas = JSON.stringify(m);
    usaMarcas(m);
  } catch (e) { console.error(e); falhou = String(e && e.message || '') || true; }
  pronto = true;
  if (conta.tv) modo(true);
  chegou();
})();
// Para o site (computador): o que a janela do título, o cartaz e o destaque usam.
window.EuroplayTelas = { titulo: id => porId[id], montaPedido, dados, minutos, barrinha, paradaEm, limpo, favorita, toca,
  grupo: (tipo, g) => grupos[tipo].get(g) || [], visto: id => visto[id], soltaConexao, retomaAd, capaAd, perguntaNuvem,
  /** Põe nos [data-foto] de raiz as capas que já existem (guardadas ou tiradas nesta visita). */
  pintaCapas: raiz => $$('[data-foto]', raiz).forEach(a => { const u = fotoDe(a.dataset.foto), q = $('.ad-quadro', a); if (u && q && !$('img, canvas', q)) { poeFoto(q, u, 'ad-img cheia'); a.classList.add('com-foto'); } }) };
})();
