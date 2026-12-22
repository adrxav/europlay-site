/* Europlay no navegador.
   As telas são as mesmas do app (app.js, dados.js, estilo.css). Aqui fica o papel que no app é da parte Android:
   entrar com o código (ou usuário e senha da lista), baixar a lista M3U direto do servidor, tocar os vídeos
   e guardar favoritos e onde a pessoa parou, juntando com o que ela fez em outros aparelhos. */
(() => {
'use strict';
const BANCO = 'https://wznkbbmpqqgfhzlqoglf.supabase.co/rest/v1/rpc/';
const CHAVE_API = 'sb_publishable_JDFYqdJvkLMCs-TdzK4Gog_F2lVLzXO';
const DIA = 24 * 3600e3;
const $ = (s, r = document) => r.querySelector(s);

async function banco(funcao, corpo) {
  const r = await fetch(BANCO + funcao, { method: 'POST', headers: { apikey: CHAVE_API, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  if (!r.ok) throw Error('banco ' + r.status);
  return r.json();
}

const html = (s, onde = document.body) => { const d = document.createElement('div'); d.innerHTML = s.trim(); const e = d.firstChild; onde.appendChild(e); return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let relogioAviso;
function aviso(txt, ms = 4000) {
  const a = $('#aviso');
  if (!a) return;
  a.textContent = txt;
  a.hidden = !txt;
  clearTimeout(relogioAviso);
  if (txt) relogioAviso = setTimeout(() => { a.hidden = true; }, ms);
}

// ------------------------------------------------------------------ a lista guardada no navegador
const caixa = (() => {
  let db;
  const abre = () => db || (db = new Promise((ok, erro) => {
    const q = indexedDB.open('europlay', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('listas');
    q.onsuccess = () => ok(q.result);
    q.onerror = () => erro(q.error);
  }));
  const faz = (modo, f) => abre().then(d => new Promise((ok, erro) => {
    const t = d.transaction('listas', modo), q = f(t.objectStore('listas'));
    t.oncomplete = () => ok(q.result);
    t.onerror = () => erro(t.error);
  }));
  return { le: k => faz('readonly', s => s.get(k)).catch(() => null), grava: (k, v) => faz('readwrite', s => s.put(v, k)).catch(() => null), apaga: k => faz('readwrite', s => s.delete(k)).catch(() => null) };
})();

function baixaLista(url, avisa) {
  return new Promise((ok, erro) => {
    const w = new Worker('lista.js?v=1797952851');
    w.onmessage = ({ data }) => {
      if (data.lidos) avisa(data.lidos);
      else { w.terminate(); data.erro ? erro(Error(data.erro)) : ok(data.pronto); }
    };
    w.onerror = e => { w.terminate(); erro(Error(e.message || 'falha ao ler a lista')); };
    w.postMessage({ url });
  });
}

// ------------------------------------------------------------------ servidores em domínio que só aceita https
/* Domínios .app, .dev, .page e outros do Google são obrigados pelo navegador a usar https.
   Os servidores de lista nesses domínios só têm http: o site fala com eles pelo número de IP. */
const SO_HTTPS = /\.(app|dev|page|new|day|foo|zip|mov|bank|insurance|meme|phd|prof|esq|boo|channel|nexus|rsvp|ing|soy|dad|eat|fly|here|how|youtube|google|android|chrome|gmail)$/i;
const IP_CONHECIDO = { 'europlay.app': '79.127.137.75' };
const trocas = {};
async function preparaHost(url) {
  let h;
  try { h = new URL(url).hostname; } catch (e) { return; }
  if (!SO_HTTPS.test(h) || trocas[h]) return;
  let ip = '';
  try {
    const r = await fetch('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(h) + '&type=A', { headers: { accept: 'application/dns-json' } });
    const a = ((await r.json()).Answer || []).find(x => x.type === 1);
    if (a) ip = a.data;
  } catch (e) { /* sem DNS: usa o guardado */ }
  ip = ip || localStorage.getItem('ep_ip_' + h) || IP_CONHECIDO[h.toLowerCase()] || '';
  if (ip) { trocas[h] = ip; localStorage.setItem('ep_ip_' + h, ip); }
}
/** O mesmo endereço, com o IP no lugar do domínio que o navegador forçaria para https. */
function semHttps(url) {
  if (!url) return url;
  try { const u = new URL(url); if (u.protocol === 'http:' && trocas[u.hostname]) { u.hostname = trocas[u.hostname]; return u.toString(); } } catch (e) { /* endereço estranho: segue igual */ }
  return url;
}

// ------------------------------------------------------------------ entrar
const sessao = JSON.parse(localStorage.getItem('ep_sessao') || 'null');
if (sessao) comeca(sessao); else entrada();

function entrada(erro) {
  document.title = 'Entrar | Europlay';
  const e = html(`<main id="entrada">
    <form class="cartao-entrada" novalidate>
      <img src="img/logo.png" alt="Europlay">
      <h1>Assista no computador</h1>
      <p>Digite o código de acesso que você recebeu.</p>
      <label for="codigo">Código de acesso</label>
      <input class="campo" id="codigo" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="Ex.: ABCD2345">
      <details><summary>Tenho usuário e senha da lista</summary>
        <label for="usuario">Usuário</label><input class="campo" id="usuario" autocomplete="username" spellcheck="false">
        <label for="senha">Senha</label><input class="campo" id="senha" type="password" autocomplete="current-password">
      </details>
      <button class="bt cor">Entrar</button>
      <p class="erro" role="alert"${erro ? '' : ' hidden'}>${esc(erro || '')}</p>
    </form></main>`);
  const f = $('form', e), err = $('.erro', e);
  $('#codigo').focus();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const codigo = $('#codigo').value.trim(), usuario = $('#usuario').value.trim(), senha = $('#senha').value;
    if (!codigo && !(usuario && senha)) { err.hidden = false; err.textContent = 'Digite o código de acesso.'; return; }
    const bt = $('button', f);
    bt.disabled = true; bt.textContent = 'Entrando…'; err.hidden = true;
    try {
      const r = await banco('entra', codigo ? { p_codigo: codigo } : { p_usuario: usuario, p_senha: senha });
      if (!r) throw Error('nao');
      localStorage.setItem('ep_sessao', JSON.stringify(r));
      e.remove();
      comeca(r);
    } catch (x) {
      err.hidden = false;
      err.textContent = x.message === 'nao' ? 'Código não encontrado ou acesso não liberado. Fale com quem te vendeu a lista.' : 'Sem conexão com o Europlay agora. Tente de novo em instantes.';
      bt.disabled = false; bt.textContent = 'Entrar';
    }
  };
}

function sai(usuario) {
  localStorage.removeItem('ep_sessao');
  (usuario ? caixa.apaga('lista_' + usuario) : Promise.resolve()).then(() => { location.hash = ''; location.reload(); });
}

// ------------------------------------------------------------------ depois de entrar
function comeca(s) {
  const credenciais = (() => { try { const u = new URL(s.lista); return { u: u.searchParams.get('username') || s.usuario, p: u.searchParams.get('password') || '', base: u.origin }; } catch (e) { return { u: s.usuario, p: '', base: '' }; } })();
  // Acesso tirado pelo dono: sai na próxima vez que abrir (sem internet, segue com o que tem).
  banco('entra', { p_codigo: null, p_usuario: s.usuario, p_senha: credenciais.p }).then(r => { if (r === null) sai(s.usuario); }).catch(() => {});

  let lista = null;
  const listaPronta = (async () => {
    await preparaHost(s.lista);
    const guardada = await caixa.le('lista_' + s.usuario);
    if (guardada) await preparaHost(guardada.base);
    if (guardada && Date.now() - guardada.em < DIA) return guardada;
    const nova = () => baixaLista(semHttps(s.lista), lidos => mostraBaixando(lidos)).then(async l => { await preparaHost(l.base); l.em = Date.now(); caixa.grava('lista_' + s.usuario, l); return l; });
    if (guardada) { nova().catch(() => {}); return guardada; }   // abre com a de ontem e troca na próxima vez
    try { return await nova(); } finally { mostraBaixando(0); }
  })().then(l => { lista = l; return l; });

  let barra;
  function mostraBaixando(lidos) {
    if (!lidos) { if (barra) barra.remove(); barra = null; return; }
    if (!barra) barra = html('<div class="baixando" role="status"><p>Baixando sua lista pela primeira vez…</p><b></b><small>Isso só acontece uma vez por dia.</small></div>');
    $('b', barra).textContent = (lidos / 1e6).toFixed(0) + ' MB';
  }

  // ---------------------------------------------------------------- favoritos e onde parou
  /* Cada coisa é guardada com a hora em que mudou: f:tipo:nome (favorito), c:nome (canal visto),
     v:filme:nome [segundos, %], v:serie:nome [temporada, episódio], e:chave do episódio [segundos, %].
     Ao juntar com o banco, vence a mais nova. */
  const GUARDA = 'ep_marcas_' + s.usuario;
  const marcas = JSON.parse(localStorage.getItem(GUARDA) || '{}');
  let sujas = {}, relogioManda, iniciou = false;
  const salva = () => { try { localStorage.setItem(GUARDA, JSON.stringify(marcas)); } catch (e) { /* sem espaço */ } };
  function poe(k, v) {
    marcas[k] = sujas[k] = { v, em: Date.now() };
    salva();
    clearTimeout(relogioManda);
    relogioManda = setTimeout(manda, 2500);
  }
  const vale = k => marcas[k] && marcas[k].v;
  async function manda() {
    const lote = sujas;
    if (!Object.keys(lote).length) return;
    sujas = {};
    try { const r = await banco('grava_marcas', { p_chave: s.chave, p_novos: lote }); if (r) junta(r); }
    catch (e) { sujas = Object.assign(lote, sujas); relogioManda = setTimeout(manda, 30000); }
  }
  function junta(remoto) {
    let mudou = false;
    for (const k in remoto) {
      const x = remoto[k], a = marcas[k];
      if (x && (!a || (x.em || 0) > (a.em || 0))) { marcas[k] = x; mudou = true; }
    }
    if (mudou) { salva(); mostraAvatar(); if (iniciou && !tocando()) diz('marcas', resumo()); }
  }
  const puxa = () => banco('le_marcas', { p_chave: s.chave }).then(r => { if (r) junta(r); }).catch(() => {});
  const primeiraPuxada = Promise.race([puxa(), new Promise(ok => setTimeout(ok, 4000))]);
  setInterval(() => { if (!document.hidden) puxa(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) manda(); else puxa(); });
  addEventListener('pagehide', () => { guardaPosicao(); manda(); });

  /** No formato que as telas recebem do aparelho. */
  function resumo() {
    const j = { filmeFav: [], serieFav: [], canalFav: [], canalVisto: [], filmeVisto: [], serieVista: [] };
    const itens = Object.entries(marcas).filter(([, x]) => x && x.v).sort((a, b) => b[1].em - a[1].em);
    for (const [k, { v, em }] of itens) {
      const q = k.slice(0, 2), r = k.slice(2), i = r.indexOf(':'), tipo = r.slice(0, i), nome = r.slice(i + 1);
      if (q === 'f:' && j[tipo + 'Fav']) j[tipo + 'Fav'].push(nome);
      else if (q === 'c:') j.canalVisto.push([r, em]);
      else if (q === 'v:' && tipo === 'filme') j.filmeVisto.push([nome, v[0], v[1]]);
      else if (q === 'v:' && tipo === 'serie') j.serieVista.push([nome, v[0], v[1]]);
    }
    return j;
  }
  const diz = (o, r) => setTimeout(() => window.doAparelho && window.doAparelho(o, r), 0);

  // ---------------------------------------------------------------- episódios
  function detalhe(tipo, num, nome) {
    if (tipo !== 'serie' || !lista) return {};
    const l = lista.eps[num] || [], serie = lista.c.series.find(x => x[3] === num), capa = serie ? serie[2] : '';
    const temporadas = [...new Set(l.map(x => x[0]))], episodios = [];
    temporadas.forEach((tn, s) => {
      l.filter(x => x[0] === tn).forEach((x, e) => {
        const nomeTemp = tn ? 'Temporada ' + tn : 'Especiais', k = nome + nomeTemp + x[2], p = vale('e:' + k);
        episodios.push({ t: x[2], tn: nomeTemp, s, e, k, temp: tn, num: x[1], id: x[3], x: x[4], img: x[5] || capa, pos: p ? p[0] : 0, pro: p ? p[1] : 0 });
      });
    });
    return { episodios };
  }

  // ---------------------------------------------------------------- vídeo
  const sala = html(`<div id="sala" hidden>
      <video playsinline preload="auto"></video>
      <div class="barra-sala">
        <button class="bt" data-sala="volta" aria-label="Voltar">← Voltar</button>
        <strong class="nome-sala"></strong>
        <span class="botoes-sala"></span>
      </div>
      <p class="falha-sala" role="alert" hidden></p>
    </div>`), video = $('video', sala);
  let pedido = null, item = null, modo = '', hls = null, relogioBarra, ultimaGuarda = 0;
  const tocando = () => modo === 'cheio';
  const enc = encodeURIComponent;
  function endereco(tipo, it) {
    if (it.u) return semHttps(it.u);
    const pasta = tipo === 'canal' ? 'live' : tipo === 'serie' ? 'series' : 'movie';
    const fim = tipo === 'canal' ? 'm3u8' : it.x || 'mp4';
    return semHttps(`${(lista && lista.base) || credenciais.base}/${pasta}/${enc(credenciais.u)}/${enc(credenciais.p)}/${it.id}.${fim}`);
  }
  async function carrega(url, pos) {
    if (hls) { hls.destroy(); hls = null; }
    $('.falha-sala').hidden = true;
    if (/\.m3u8(\?|$)/.test(url) && !video.canPlayType('application/vnd.apple.mpegurl')) {
      if (!window.Hls) await new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js'; sc.onload = ok; sc.onerror = erro; document.head.appendChild(sc); });
      hls = new window.Hls({ maxBufferLength: 20 });
      hls.on(window.Hls.Events.ERROR, (e, d) => { if (d.fatal) falhou(); });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else {
      video.src = url;
    }
    if (pos > 5) video.addEventListener('loadedmetadata', () => { video.currentTime = pos; }, { once: true });
    toca();
  }
  function toca() {
    video.play().catch(() => { video.muted = true; video.play().catch(() => {}); });
  }
  function falhou() {
    if (modo === 'atras') { paraPrevia(); diz('previa', 0); return; }
    const f = $('.falha-sala');
    f.hidden = false;
    const quatroK = video.error && video.error.code === 4 && pedido && /4k|uhd|2160/i.test(pedido.nome + ' ' + (item && item.n || ''));
    f.textContent = quatroK ? 'Este título está em 4K, num formato que este computador não consegue tocar no navegador. Procure a versão sem 4K do mesmo filme.'
      : 'Não deu para abrir este vídeo. O servidor pode estar ocupado ou a sua lista já está em uso em outra tela.';
  }
  video.addEventListener('error', falhou);
  video.addEventListener('playing', () => { $('.falha-sala').hidden = true; if (modo === 'atras') diz('previa', 1); });
  video.addEventListener('timeupdate', () => { if (tocando() && Date.now() - ultimaGuarda > 15000) guardaPosicao(); });
  video.addEventListener('pause', () => { if (tocando()) guardaPosicao(); });
  video.addEventListener('ended', () => { if (!tocando()) return; if (!proximo(1)) fecha(); });

  function guardaPosicao() {
    if (!tocando() || !pedido || pedido.tipo === 'canal' || !video.duration || !isFinite(video.duration)) return;
    ultimaGuarda = Date.now();
    const seg = Math.floor(video.currentTime), pro = Math.min(100, Math.round(video.currentTime / video.duration * 100));
    if (seg < 5) return;
    if (pedido.tipo === 'filme') poe('v:filme:' + pedido.nome, [seg, pro]);
    else { poe('v:serie:' + pedido.nome, [item.s, item.e]); poe('e:' + item.k, [seg, pro]); }
  }
  function mostraBarra() {
    sala.classList.add('mexeu');
    clearTimeout(relogioBarra);
    relogioBarra = setTimeout(() => { if (!video.paused) sala.classList.remove('mexeu'); }, 3000);
  }
  function abreItem(i, pos) {
    pedido.i = i;
    item = pedido.itens[i];
    $('.nome-sala').textContent = pedido.tipo === 'filme' ? item.n || pedido.nome : item.n || '';
    const b = $('.botoes-sala');
    b.innerHTML = pedido.tipo === 'canal' ? '<button class="bt" data-sala="-1">◀ Canal anterior</button><button class="bt" data-sala="1">Próximo canal ▶</button>'
      : pedido.tipo === 'serie' && i < pedido.itens.length - 1 ? '<button class="bt" data-sala="1">Próximo episódio ▶</button>' : '';
    if (pedido.tipo === 'canal') poe('c:' + item.nome, 1);
    carrega(endereco(pedido.tipo, item), pos);
    mostraBarra();
  }
  function proximo(d) {
    if (!pedido || pedido.tipo === 'filme') return false;
    const i = pedido.i + d;
    if (i < 0 || i >= pedido.itens.length) return false;
    guardaPosicao();
    const p = pedido.tipo === 'serie' ? vale('e:' + pedido.itens[i].k) : null;
    abreItem(i, p && p[1] < 95 ? p[0] : 0);
    return true;
  }
  function tocaPedido(p) {
    const veio = modo === 'atras' && item && endereco(p.tipo, p.itens[p.i]) === endereco(p.tipo, item);
    pedido = p;
    modo = 'cheio';
    sala.className = 'cheio';
    sala.hidden = false;
    video.controls = true;
    video.muted = false;
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) sala.requestFullscreen().catch(() => {});
    // O "voltar" do navegador fecha o vídeo e não mexe nas telas de trás.
    if (!(history.state && history.state.sala)) history.pushState(Object.assign({}, history.state, { sala: 1 }), '');
    if (veio) { item = p.itens[p.i]; abreItemSemCarregar(); toca(); } else abreItem(p.i, p.pos || 0);
    video.focus();
  }
  function abreItemSemCarregar() {
    $('.nome-sala').textContent = item.n || pedido.nome;
    $('.botoes-sala').innerHTML = pedido.tipo === 'serie' && pedido.i < pedido.itens.length - 1 ? '<button class="bt" data-sala="1">Próximo episódio ▶</button>' : '';
    mostraBarra();
  }
  function fecha() {
    guardaPosicao();
    manda();
    para();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (history.state && history.state.sala) history.back();
    diz('marcas', resumo());
  }
  function para() {
    modo = '';
    pedido = null; item = null;
    if (hls) { hls.destroy(); hls = null; }
    video.pause();
    video.removeAttribute('src');
    video.load();
    sala.hidden = true;
    sala.className = '';
  }
  function previa(p) {
    if (tocando()) return;
    pedido = { tipo: p.tipo, nome: '', itens: [p.item], i: 0 };
    item = p.item;
    modo = 'atras';
    sala.className = 'atras';
    sala.hidden = false;
    video.controls = false;
    video.muted = false;
    carrega(endereco(p.tipo, p.item), p.pos || 0);
  }
  function paraPrevia() { if (modo === 'atras') para(); }

  sala.addEventListener('click', e => {
    const b = e.target.closest('[data-sala]');
    if (!b) return;
    if (b.dataset.sala === 'volta') fecha(); else proximo(+b.dataset.sala);
  });
  sala.addEventListener('mousemove', mostraBarra);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && tocando()) mostraBarra(); });
  // Com o vídeo aberto, as teclas são dele: as telas de trás não andam.
  addEventListener('keydown', e => {
    if (!tocando()) return;
    e.stopImmediatePropagation();
    mostraBarra();
    const k = e.key;
    if (k === 'Escape' || k === 'Backspace' || k === 'BrowserBack') { if (!document.fullscreenElement) { e.preventDefault(); fecha(); } }
    else if (k === ' ' || k === 'k' || k === 'Enter') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); video.paused ? toca() : video.pause(); }
    else if (k === 'ArrowRight' || k === 'ArrowLeft') { if (pedido.tipo !== 'canal') { e.preventDefault(); video.currentTime = Math.max(0, video.currentTime + (k === 'ArrowRight' ? 10 : -10)); } }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { if (pedido.tipo === 'canal') { e.preventDefault(); proximo(k === 'ArrowUp' ? -1 : 1); } }
    else if (k === 'f') { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : sala.requestFullscreen().catch(() => {}); }
    else if (k === 'n') { e.preventDefault(); proximo(1); }
  }, true);
  addEventListener('popstate', () => { if (tocando() && !(history.state && history.state.sala)) fecha(); });

  // ---------------------------------------------------------------- o "aparelho" que as telas chamam
  const conta = { perfil: s.nome || s.usuario, idPerfil: s.usuario, tv: false, lista: s.nome || 'Europlay', versao: 'Site' };
  window.Aparelho = {
    conta: () => JSON.stringify(conta),
    marcas: () => { primeiraPuxada.then(() => { iniciou = true; diz('marcas', resumo()); }); },
    favorito: (tipo, nome, sim) => { poe('f:' + tipo + ':' + nome, sim ? 1 : 0); diz('marcas', resumo()); },
    esquece: (tipo, nome) => { poe('v:' + tipo + ':' + nome, 0); diz('marcas', resumo()); },
    detalhe: (chave, tipo, num, nome) => { listaPronta.then(() => diz('detalhe', { chave, d: detalhe(tipo, num, nome) }), () => diz('detalhe', { chave, d: null })); },
    toca: j => tocaPedido(JSON.parse(j)),
    previa: j => previa(JSON.parse(j)),
    paraPrevia,
    paraClipe: () => {},
    vitrine: () => {},
    perfis: () => escolheAvatar(),
    confereSenha: () => false,
    trailer: id => open('https://www.youtube.com/watch?v=' + enc(id), '_blank', 'noopener'),
    compartilha: txt => {
      const t = txt + ' ' + location.origin;
      if (navigator.share) navigator.share({ text: t }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => aviso('Copiado para mandar'), () => {});
    },
    abre: o => {
      if (o === 'recarrega') {
        caixa.apaga('lista_' + s.usuario).then(() => location.reload());
      } else if (o === 'troca') {
        if (confirm('Sair desta conta e entrar com outro código?')) sai(s.usuario);
      } else aviso('Essa opção fica no app da TV e do celular.');
    },
  };

  // ---------------------------------------------------------------- avatar (os mesmos 8 desenhos do app; a escolha vale em todo computador)
  const avatar = () => { const a = vale('a:avatar'); return a >= 1 && a <= 8 ? a - 1 : 0; };
  function mostraAvatar() {
    document.querySelectorAll('img[src$="avatar.png"], img[data-avatar]').forEach(i => { i.dataset.avatar = 1; i.src = 'avatares/' + avatar() + '.png'; });
  }
  let janela = null;
  function escolheAvatar() {
    if (janela) return;
    janela = html(`<div class="janela-perfil" role="dialog" aria-modal="true" aria-label="Seu perfil"><div class="caixa-perfil">
        <h2>${esc(conta.perfil)}</h2><p>Escolha o seu avatar</p>
        <div class="avatares">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<button data-av="${i}" aria-pressed="${i === avatar()}" aria-label="Avatar ${i + 1}"><img src="avatares/${i}.png" alt=""></button>`).join('')}</div>
        <div class="acoes-perfil"><button class="bt" data-fecha>Fechar</button><button class="bt" data-sai>Sair da conta</button></div>
      </div></div>`);
    const fecha = () => { if (janela) janela.remove(); janela = null; };
    janela.addEventListener('click', e => {
      const b = e.target.closest('[data-av]');
      if (b) { poe('a:avatar', +b.dataset.av + 1); mostraAvatar(); fecha(); aviso('Avatar trocado'); }
      else if (e.target.closest('[data-sai]')) { if (confirm(`Sair da conta ${conta.perfil} neste computador?`)) sai(s.usuario); }
      else if (e.target.closest('[data-fecha]') || e.target === janela) fecha();
    });
    janela.addEventListener('keydown', e => { e.stopImmediatePropagation(); if (e.key === 'Escape') fecha(); });
    $('[aria-pressed="true"]', janela).focus();
  }
  addEventListener('keydown', e => { if (janela) { e.stopImmediatePropagation(); if (e.key === 'Escape') { janela.remove(); janela = null; } } }, true);
  mostraAvatar();

  // ---------------------------------------------------------------- as telas do app
  const carregaScript = src => new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = erro; document.body.appendChild(sc); });
  carregaScript('dados.js?v=1797952851').then(() => {
    /* global Dados */
    Dados.abre = () => listaPronta.then(l => Dados.monta(l.c));
    return carregaScript('app.js?v=1797952851');
  }).catch(e => { console.error(e); aviso('Não deu para abrir o Europlay. Recarregue a página.', 1e9); });
}
})();
