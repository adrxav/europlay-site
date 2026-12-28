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

// ------------------------------------------------------------------ celular: pôr o site na tela inicial
/* Só em celular (Android ou iPhone), e só quando ainda não foi aberto pelo ícone. No Android, quando o navegador
   deixa, o botão abre a instalação dele; senão (iPhone, ou o site em http) mostra os passos do próprio navegador. */
(() => {
  const ua = navigator.userAgent, iphone = /iPhone|iPod/.test(ua), android = /Android/.test(ua) && /Mobile/.test(ua);
  const celular = iphone || android || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 && !/iPad|Tablet/.test(ua));
  if (!celular || matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  let pedido = null, aviso_ = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedido = e; });
  addEventListener('appinstalled', () => { localStorage.setItem('ep_instala', Date.now() + 3650 * DIA); if (aviso_) aviso_.remove(); });
  if (Date.now() - (+localStorage.getItem('ep_instala') || 0) < 3 * DIA) return;   // fechou o aviso: volta em 3 dias
  const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const COMPARTILHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const fecha = () => { localStorage.setItem('ep_instala', Date.now()); aviso_.classList.remove('aberto'); setTimeout(() => aviso_.remove(), 400); };
  setTimeout(() => {
    aviso_ = html(`<aside class="instala" role="dialog" aria-label="Adicionar o Europlay à tela inicial">
      <img src="icone/192.png" alt=""><div class="instala-txt"><b>Europlay na tela inicial</b><small>Abra direto do ícone, como um aplicativo.</small></div>
      <button class="bt cor" data-instala>Adicionar</button><button class="instala-x" aria-label="Agora não">${X}</button></aside>`);
    requestAnimationFrame(() => requestAnimationFrame(() => aviso_.classList.add('aberto')));
    $('.instala-x', aviso_).onclick = fecha;
    $('[data-instala]', aviso_).onclick = async () => {
      if (pedido) {
        const p = pedido; pedido = null;
        p.prompt();
        const r = await p.userChoice.catch(() => ({}));
        if (r.outcome === 'accepted') { localStorage.setItem('ep_instala', Date.now() + 3650 * DIA); aviso_.remove(); }
        return;
      }
      aviso_.classList.add('passos');
      $('.instala-txt', aviso_).innerHTML = iphone
        ? `<b>Adicionar à Tela de Início</b><ol><li>Toque em ${COMPARTILHA} <strong>Compartilhar</strong> no navegador</li><li>Role e toque em <strong>Adicionar à Tela de Início</strong></li><li>Toque em <strong>Adicionar</strong></li></ol>`
        : `<b>Adicionar à tela inicial</b><ol><li>Toque no menu <strong>⋮</strong> do navegador, no canto de cima</li><li>Toque em <strong>Adicionar à tela inicial</strong> (ou <strong>Instalar app</strong>)</li><li>Confirme em <strong>Adicionar</strong></li></ol>`;
      $('[data-instala]', aviso_).remove();
    };
  }, 2500);
})();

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
    const w = new Worker('lista.js?v=1798429198');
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
/* A porta de entrada é https://europlay.site/entrar: ela confere o acesso no banco e manda a pessoa para cá com
   a sessão em #entrar=<base64url do JSON>. O fragmento não vai a servidor nenhum e sai da barra na hora.
   A tela de entrada antiga (abaixo) só aparece com ?local, para teste. */
const PORTA = 'https://europlay.site/entrar';
const LOCAL = new URLSearchParams(location.search).has('local');
(() => {
  const m = /^#entrar=([\w-]+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const b = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))));
    if (s && typeof s.usuario === 'string' && typeof s.lista === 'string' && /^https?:\/\//.test(s.lista)) {
      const antes = JSON.parse(localStorage.getItem('ep_sessao') || 'null');
      if (antes && antes.usuario !== s.usuario) { caixa.apaga('lista_' + antes.usuario); caixa.apaga('eps_' + antes.usuario); }
      localStorage.setItem('ep_sessao', JSON.stringify({ usuario: s.usuario, lista: s.lista, chave: s.chave, nome: s.nome }));
    }
  } catch (e) { /* sessão estragada: segue sem */ }
})();
const sessao = JSON.parse(localStorage.getItem('ep_sessao') || 'null');
if (sessao) comeca(sessao); else if (LOCAL) entrada(); else location.replace(PORTA);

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

/** bloqueado: o dono tirou o acesso no painel (a porta mostra o aviso). */
function sai(usuario, bloqueado) {
  localStorage.removeItem('ep_sessao');
  (usuario ? Promise.all([caixa.apaga('lista_' + usuario), caixa.apaga('eps_' + usuario)]) : Promise.resolve()).then(() => {
    if (LOCAL) { location.hash = ''; location.reload(); } else location.replace(PORTA + '?saiu=' + (bloqueado ? 'bloqueado' : '1'));
  });
}

// ------------------------------------------------------------------ depois de entrar
function comeca(s) {
  const credenciais = (() => { try { const u = new URL(s.lista); return { u: u.searchParams.get('username') || s.usuario, p: u.searchParams.get('password') || '', base: u.origin }; } catch (e) { return { u: s.usuario, p: '', base: '' }; } })();
  // Acesso tirado pelo dono: sai na próxima vez que abrir (sem internet, segue com o que tem).
  banco('entra', { p_codigo: null, p_usuario: s.usuario, p_senha: credenciais.p }).then(r => { if (r === null) sai(s.usuario, true); }).catch(() => {});

  let lista = null;
  const listaPronta = (async () => {
    await preparaHost(s.lista);
    const guardada = await caixa.le('lista_' + s.usuario);
    if (guardada) await preparaHost(guardada.base);
    const forca = sessionStorage.getItem('ep_atualiza');   // "Atualizar lista": baixa de novo, mas fica com a guardada se o servidor falhar
    sessionStorage.removeItem('ep_atualiza');
    if (guardada && !forca && guardada.v === 2 && Date.now() - guardada.em < DIA) return abreLista(guardada);   // a do formato antigo é trocada já
    /* A lista vem do Worker já em texto: o catálogo num texto só (o navegador guarda e lê texto muito mais rápido
       que milhares de objetos, o que pesa muito no Safari do iPhone) e os episódios à parte, lidos só ao abrir uma série. */
    const nova = () => baixaLista(semHttps(s.lista), lidos => mostraBaixando(lidos)).then(async l => {
      await preparaHost(l.base);
      l.em = Date.now();
      const eps = l.eps; delete l.eps;
      await caixa.grava('eps_' + s.usuario, eps);
      caixa.grava('lista_' + s.usuario, l);
      l.eps = eps;
      return l;
    });
    if (guardada && !forca) { setTimeout(() => nova().catch(() => {}), 20000); return abreLista(guardada); }   // abre com a de ontem e troca na próxima vez
    try { return abreLista(await nova()); } catch (e) { if (guardada) return abreLista(guardada); throw e; } finally { mostraBaixando(0); }
  })().then(l => { lista = l; return l; });
  /** Do formato guardado para o usado: o catálogo em texto vira objeto; os episódios ficam para depois. */
  function abreLista(g) {
    if (g.v !== 2) return g;   // guardada antes desta versão: tudo junto, como era
    const l = { v: 2, c: JSON.parse(g.c), base: g.base, total: g.total, em: g.em };
    if (g.eps) epsGuardados = g.eps;
    return l;
  }
  let epsGuardados = null;
  async function episodiosDe(num) {
    if (lista && lista.v !== 2) return (lista.eps && lista.eps[num]) || [];
    if (!epsGuardados) epsGuardados = (await caixa.le('eps_' + s.usuario)) || {};
    const e = epsGuardados[num];
    return typeof e === 'string' ? (epsGuardados[num] = JSON.parse(e)) : e || [];
  }

  let barra;
  function mostraBaixando(lidos) {
    if (!lidos) { if (barra) barra.remove(); barra = null; return; }
    if (!barra) barra = html('<div class="baixando" role="status"><p>Baixando sua lista pela primeira vez…</p><b></b><small>Isso só acontece uma vez por dia.</small></div>');
    $('b', barra).textContent = (lidos / 1e6).toFixed(0) + ' MB';
  }

  // ---------------------------------------------------------------- favoritos e onde parou
  /* Cada coisa é guardada com a hora em que mudou: f:tipo:nome (favorito), c:nome (canal visto),
     v:filme:nome [segundos, %], v:serie:nome [temporada, episódio], e:série|temporada|número [segundos, %].
     Na frente vai o nome do perfil, igual ao do app ("adrx/f:filme:Nome"); "perfis" é a lista que o app manda,
     [{n: nome, a: avatar 0-7}]. Ao juntar com o banco, vence a mais nova. */
  const GUARDA = 'ep_marcas_' + s.usuario;
  const marcas = JSON.parse(localStorage.getItem(GUARDA) || '{}');
  let sujas = {}, relogioManda, iniciou = false;
  const salva = () => { try { localStorage.setItem(GUARDA, JSON.stringify(marcas)); } catch (e) { /* sem espaço */ } };
  let px = '';
  const SEM_PERFIL = /^[fcvea]:/;
  const minhas = k => px ? k.startsWith(px) : SEM_PERFIL.test(k);
  function poe(k, v) { poeCru(px + k, v); }
  function poeCru(k, v) {
    marcas[k] = sujas[k] = { v, em: Date.now() };
    salva();
    clearTimeout(relogioManda);
    relogioManda = setTimeout(manda, 2500);
  }
  const vale = k => marcas[px + k] && marcas[px + k].v;
  const perfisDoApp = () => (marcas.perfis && Array.isArray(marcas.perfis.v) ? marcas.perfis.v : []).filter(p => p && p.n);
  const chaveEp = (serie, it) => 'e:' + serie + '|' + it.temp + '|' + it.num;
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
  const primeira = puxa();
  const primeiraPuxada = Promise.race([primeira, new Promise(ok => setTimeout(ok, 4000))]);
  setInterval(() => { if (!document.hidden) puxa(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) manda(); else puxa(); });
  addEventListener('pagehide', () => { guardaPosicao(); manda(); });

  /** No formato que as telas recebem do aparelho. */
  function resumo() {
    const j = { filmeFav: [], serieFav: [], canalFav: [], canalVisto: [], filmeVisto: [], serieVista: [] };
    const itens = Object.entries(marcas).filter(([k, x]) => x && x.v && minhas(k)).sort((a, b) => b[1].em - a[1].em);
    for (const [kk, { v, em }] of itens) {
      const k = kk.slice(px.length);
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
  async function detalhe(tipo, num, nome) {
    if (tipo !== 'serie' || !lista) return {};
    const l = await episodiosDe(num), serie = lista.c.series.find(x => x[3] === num), capa = serie ? serie[2] : '';
    const temporadas = [...new Set(l.map(x => x[0]))], episodios = [];
    temporadas.forEach((tn, s) => {
      l.filter(x => x[0] === tn).forEach((x, e) => {
        const nomeTemp = tn ? 'Temporada ' + tn : 'Especiais', k = nome + nomeTemp + x[2], p = vale(chaveEp(nome, { temp: tn, num: x[1] }));
        episodios.push({ t: x[2], tn: nomeTemp, s, e, k, temp: tn, num: x[1], id: x[3], x: x[4], img: x[5] || capa, pos: p ? p[0] : 0, pro: p ? p[1] : 0 });
      });
    });
    return { episodios };
  }

  // ---------------------------------------------------------------- vídeo
  // O mesmo player do app: voltar e "desde o início" no alto, o nome à direita; embaixo pausa, tempo, barra e os botões.
  const T = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const favoritoSala = () => pedido && pedido.naLista ? 'Tirar da lista' : pedido && pedido.adulto ? 'Guardar nos favoritos' : 'Guardar na minha lista';
  const IS = {
    somar: T('M12 5v14M5 12h14'), feito: T('M5 12.5l4.5 4.5L19 7.5'),
    volta: T('M19 12H5M11 6l-6 6 6 6'), inicio: T('M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4'),
    pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.2v14H7zM13.8 5H17v14h-3.2z" fill="currentColor"/></svg>',
    toca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    proximo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14l9-7zM16.5 5h2.5v14h-2.5z" fill="currentColor"/></svg>',
    lista: T('M4 6.5h13v10H4zM7.5 19.5H20V9.5'), ajuste: T('M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM15 12a3 3 0 1 1-6 0a3 3 0 0 1 6 0z'),
    som: T('M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'), mudo: T('M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5'),
    cheia: T('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'), fecha: T('M6 6l12 12M18 6L6 18'),
    transmite: T('M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6M2 12a9 9 0 0 1 8 8M2 16a5 5 0 0 1 4 4M2 20h.01'),
  };
  const sala = html(`<div id="sala" tabindex="-1" hidden>
      <video playsinline preload="auto"></video>
      <div class="girando-sala" hidden></div>
      <div class="controles-sala">
        <div class="topo-sala"><button class="rd-sala" data-sala="volta" aria-label="Sair do vídeo">${IS.volta}</button><button class="rd-sala" data-sala="inicio" aria-label="Assistir desde o início">${IS.inicio}</button><strong class="nome-sala forte"></strong><button class="rd-sala tv-sala" data-sala="tv" aria-label="Transmitir para a TV" hidden>${IS.transmite}</button></div>
      <div class="natv-sala" hidden>${IS.transmite}<b class="forte">Transmitindo para a TV</b><small>Use os botões daqui para pausar, voltar e avançar.</small></div>
        <div class="baixo-sala">
          <div class="linha-sala"><button class="rd-sala grande" data-sala="pausa" aria-label="Pausar">${IS.pausa}</button>
            <span class="tempo-sala">0:00</span><input class="barra-sala" type="range" min="0" max="1000" value="0" aria-label="Posição do vídeo"><span class="total-sala"></span><span class="aovivo-sala">AO VIVO</span></div>
          <div class="fila-sala"></div>
        </div>
      </div>
      <button class="seguinte-sala" data-sala="1" hidden></button>
      <div class="painel-sala" hidden></div>
      <p class="falha-sala" role="alert" hidden></p>
    </div>`), video = $('video', sala);
  // ---------------------------------------------------------------- transmitir para a TV
  /* Chrome e Edge (computador e Android): Remote Playback, que acha Chromecast e TVs com Google TV.
     Safari (iPhone, iPad e Mac): AirPlay. Os botões do player continuam mandando na TV. */
  const botaoTv = $('[data-sala="tv"]', sala), temAirplay = 'WebKitPlaybackTargetAvailabilityEvent' in window, temRemoto = !!video.remote;
  if (temRemoto || temAirplay) botaoTv.hidden = false;   // sempre à vista, como na Netflix: o próprio aparelho diz se não achou TV
  const naTv = sim => {
    sala.classList.toggle('na-tv', sim);
    $('.natv-sala', sala).hidden = !sim;
    botaoTv.setAttribute('aria-label', sim ? 'Transmitindo para a TV' : 'Transmitir para a TV');
    diz('tv', sim ? 'a TV' : '');
  };
  if (temRemoto) for (const ev of ['connect', 'connecting', 'disconnect']) video.remote.addEventListener(ev, () => naTv(video.remote.state !== 'disconnected'));
  if (temAirplay) video.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => naTv(!!video.webkitCurrentPlaybackTargetIsWireless));
  function transmite() {
    if (temAirplay && video.webkitShowPlaybackTargetPicker) { video.webkitShowPlaybackTargetPicker(); return; }
    if (!temRemoto) return;
    if (hls) { aviso('Canal ao vivo: para mandar para a TV, use o menu do Chrome (⋮) › Transmitir… e escolha a TV.', 9000); return; }
    video.remote.prompt().catch(e => {
      if (e && e.name === 'NotFoundError') aviso('Nenhuma TV encontrada. Confira se a TV ou o Chromecast está ligado e no mesmo Wi-Fi.', 7000);
      else if (e && e.name === 'NotSupportedError') aviso('Este vídeo não pode ir direto para a TV. Use o menu do Chrome (⋮) › Transmitir… e escolha a TV.', 9000);
      else if (e && e.name !== 'AbortError' && e.name !== 'NotAllowedError') aviso('Não consegui transmitir agora. Tente de novo.', 5000);
    });
  }
  const hora = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  let preenche = false, arrastando = false;
  function botoesSala() {
    const vivo = pedido.tipo === 'canal', serie = pedido.tipo === 'serie';
    sala.classList.toggle('vivo', vivo);
    $('.fila-sala').innerHTML = (serie && pedido.i < pedido.itens.length - 1 ? `<button class="pilula-sala" data-sala="1">${IS.proximo}<span>Próximo episódio</span></button>` : '')
      + (pedido.itens.length > 1 ? `<button class="pilula-sala" data-sala="lista">${IS.lista}<span>${vivo ? 'Canais' : 'Episódios'}</span></button>` : '')
      + (pedido.id && window.EuroplayTelas && EuroplayTelas.titulo(pedido.id) ? `<button class="pilula-sala so-icone" data-sala="favorito" aria-pressed="${!!pedido.naLista}" aria-label="${favoritoSala()}">${pedido.naLista ? IS.feito : IS.somar}</button>` : '')
      + `<button class="pilula-sala so-icone" data-sala="som" aria-label="Som">${video.muted ? IS.mudo : IS.som}</button><input class="volume-sala" type="range" min="0" max="100" value="${Math.round(video.volume * 100)}" aria-label="Volume">`
      + `<button class="pilula-sala so-icone" data-sala="opcoes" aria-label="Opções do vídeo">${IS.ajuste}</button>`
      + `<button class="pilula-sala so-icone" data-sala="cheia" aria-label="Tela cheia">${IS.cheia}</button>`;
  }
  function atualizaSala() {
    const d = video.duration, ok = isFinite(d) && d > 0;
    if (!arrastando) { $('.tempo-sala').textContent = hora(video.currentTime); if (ok) $('.barra-sala').value = Math.round(video.currentTime / d * 1000); }
    $('.total-sala').textContent = ok ? hora(d) : '';
    const b = $('.barra-sala'), v = ok ? video.currentTime / d * 100 : 0;
    let buf = 0; try { if (ok && video.buffered.length) buf = video.buffered.end(video.buffered.length - 1) / d * 100; } catch (e) { /* sem dados */ }
    b.style.setProperty('--feito', v + '%'); b.style.setProperty('--buf', buf + '%');
    // Fim do episódio (créditos): oferece o próximo, como no app.
    const resta = ok ? d - video.currentTime : 1e9, seg = $('.seguinte-sala');
    const oferece = tocando() && pedido && pedido.tipo === 'serie' && pedido.i < pedido.itens.length - 1 && resta < Math.min(40, d * 0.05) && !video.paused;
    seg.hidden = !oferece;
    if (oferece) seg.textContent = 'Próximo episódio em ' + Math.ceil(resta) + ' s';
  }
  video.addEventListener('timeupdate', atualizaSala);
  video.addEventListener('durationchange', atualizaSala);
  video.addEventListener('progress', atualizaSala);
  const pintaPausa = () => { const b = $('[data-sala="pausa"]'); b.innerHTML = video.paused ? IS.toca : IS.pausa; b.setAttribute('aria-label', video.paused ? 'Tocar' : 'Pausar'); if (video.paused) mostraBarra(); };
  video.addEventListener('play', pintaPausa);
  video.addEventListener('pause', pintaPausa);
  video.addEventListener('waiting', () => { $('.girando-sala').hidden = false; });
  ['playing', 'canplay', 'error', 'emptied'].forEach(ev => video.addEventListener(ev, () => { $('.girando-sala').hidden = true; }));
  video.addEventListener('volumechange', () => { const b = $('[data-sala="som"]'), r = $('.volume-sala'); if (b) b.innerHTML = video.muted || !video.volume ? IS.mudo : IS.som; if (r) r.value = video.muted ? 0 : Math.round(video.volume * 100); localStorage.setItem('ep_volume', video.volume); });
  video.volume = Math.min(1, Math.max(0, +(localStorage.getItem('ep_volume') || 1)));
  sala.addEventListener('input', e => {
    if (e.target.matches('.barra-sala')) { arrastando = true; const d = video.duration; if (isFinite(d)) { $('.tempo-sala').textContent = hora(d * e.target.value / 1000); e.target.style.setProperty('--feito', e.target.value / 10 + '%'); } }
    else if (e.target.matches('.volume-sala')) { video.volume = e.target.value / 100; video.muted = !+e.target.value; }
  });
  sala.addEventListener('change', e => { if (e.target.matches('.barra-sala')) { arrastando = false; const d = video.duration; if (isFinite(d)) video.currentTime = d * e.target.value / 1000; } });
  function painelSala(tipo) {
    const pn = $('.painel-sala');
    if (!tipo) { pn.hidden = true; pn.innerHTML = ''; return; }
    if (tipo === 'lista') {
      pn.innerHTML = `<div class="cabeca-painel"><h2 class="forte">${pedido.tipo === 'canal' ? 'Canais' : 'Episódios'}</h2><button class="rd-sala" data-sala="fechapainel" aria-label="Fechar">${IS.fecha}</button></div>
        <div class="itens-painel">${pedido.itens.map((x, i) => `<button class="item-painel ${i === pedido.i ? 'agora' : ''}" data-vai="${i}">${esc(x.tn && pedido.tipo === 'serie' ? (x.t || x.n) : x.n || x.nome || '')}${pedido.tipo === 'serie' && x.temp != null ? `<small>T${x.temp} E${x.num}</small>` : ''}</button>`).join('')}</div>`;
    } else {
      const vel = video.playbackRate;
      pn.innerHTML = `<div class="cabeca-painel"><h2 class="forte">Opções</h2><button class="rd-sala" data-sala="fechapainel" aria-label="Fechar">${IS.fecha}</button></div>
        <div class="itens-painel">${pedido.tipo === 'canal' ? '' : `<p class="rotulo-painel">Velocidade</p><div class="velocidades">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => `<button class="item-painel ${v === vel ? 'agora' : ''}" data-vel="${v}">${String(v).replace('.', ',')}x${v === 1 ? ' (normal)' : ''}</button>`).join('')}</div>`}
          <button class="item-painel" data-preenche>${preenche ? 'Mostrar a imagem inteira' : 'Preencher a tela'}</button></div>`;
    }
    pn.hidden = false;
    ($('.agora', pn) || $('button', pn)).focus();
    const a = $('.agora', pn); if (a) a.scrollIntoView({ block: 'center' });
  }
  let pedido = null, item = null, modo = '', hls = null, relogioBarra, ultimaGuarda = 0;
  const tocando = () => modo === 'cheio';
  const enc = encodeURIComponent;
  function endereco(tipo, it) {
    if (it.u) return semHttps(it.u);
    const pasta = tipo === 'canal' ? 'live' : tipo === 'serie' ? 'series' : 'movie';
    const fim = tipo === 'canal' ? 'm3u8' : it.x || 'mp4';
    return semHttps(`${(lista && lista.base) || credenciais.base}/${pasta}/${enc(credenciais.u)}/${enc(credenciais.p)}/${it.id}.${fim}`);
  }
  let hlsPronto = null;
  const carregaHls = () => window.Hls ? Promise.resolve() : hlsPronto || (hlsPronto = new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js'; sc.onload = ok; sc.onerror = () => { hlsPronto = null; erro(); }; document.head.appendChild(sc); }));
  let canalPrev = null;
  async function previaCanal(p) {
    paraPreviaCanal();
    const onde = document.querySelector(p.alvo);
    if (!onde) { diz('clipe', -1); return; }
    const v = document.createElement('video'), eu = canalPrev = { v, h: null };
    v.playsInline = true; v.muted = !comSom;
    const erro = () => { if (canalPrev === eu) { paraPreviaCanal(); diz('clipe', -1); } };
    v.addEventListener('playing', () => { if (canalPrev === eu) diz('clipe', 1); });
    v.addEventListener('error', erro);
    onde.prepend(v);   // atrás do nome e dos botões
    somDaPrevia();
    try {
      const url = endereco('canal', p.item);
      if (/\.m3u8(\?|$)/.test(url) && !v.canPlayType('application/vnd.apple.mpegurl')) {
        await carregaHls();
        if (canalPrev !== eu) return;
        eu.h = new window.Hls({ maxBufferLength: 10 });
        eu.h.on(window.Hls.Events.ERROR, (e, d) => { if (d.fatal) erro(); });
        eu.h.loadSource(url);
        eu.h.attachMedia(v);
      } else v.src = url;
      v.play().catch(() => { if (canalPrev !== eu) return; v.muted = true; somDaPrevia(); v.play().catch(() => {}); });
    } catch (e) { erro(); }
  }
  function paraPreviaCanal() {
    const c = canalPrev;
    canalPrev = null;
    if (!c) return;
    if (c.h) c.h.destroy();
    c.v.pause(); c.v.removeAttribute('src'); c.v.load(); c.v.remove();
  }
  const somDaPrevia = () => { const b = document.querySelector('[data-tv-som]'); if (b) { const mudo = !canalPrev || canalPrev.v.muted; b.innerHTML = mudo ? ICO.mudo : ICO.som; b.setAttribute('aria-label', mudo ? 'Ligar o som' : 'Tirar o som'); } };
  async function carrega(url, pos) {
    if (hls) { hls.destroy(); hls = null; }
    $('.falha-sala').hidden = true;
    if (/\.m3u8(\?|$)/.test(url) && !video.canPlayType('application/vnd.apple.mpegurl')) {
      await carregaHls();
      hls = new window.Hls({ maxBufferLength: 20 });
      hls.on(window.Hls.Events.ERROR, (e, d) => { if (d.fatal) falhou(); });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else {
      video.src = url;
    }
    if (pos > 5) video.addEventListener('loadedmetadata', () => { video.currentTime = pos; }, { once: true });
    tocaVideo();
  }
  function tocaVideo() {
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
    else { poe('v:serie:' + pedido.nome, [item.s, item.e]); poe(chaveEp(pedido.nome, item), [seg, pro]); }
  }
  function mostraBarra() {
    sala.classList.add('mexeu');
    clearTimeout(relogioBarra);
    relogioBarra = setTimeout(() => { if (!video.paused && $('.painel-sala').hidden && !arrastando) sala.classList.remove('mexeu'); }, 3500);
  }
  function abreItem(i, pos) {
    pedido.i = i;
    item = pedido.itens[i];
    $('.nome-sala').textContent = pedido.tipo === 'filme' ? item.n || pedido.nome : item.n || '';
    botoesSala();
    painelSala();
    $('.barra-sala').value = 0; $('.tempo-sala').textContent = '0:00'; $('.total-sala').textContent = '';
    if (pedido.tipo === 'canal') poe('c:' + item.nome, 1);
    carrega(endereco(pedido.tipo, item), pos);
    mostraBarra();
  }
  function proximo(d) {
    if (!pedido || pedido.tipo === 'filme') return false;
    const i = pedido.i + d;
    if (i < 0 || i >= pedido.itens.length) return false;
    guardaPosicao();
    const p = pedido.tipo === 'serie' ? vale(chaveEp(pedido.nome, pedido.itens[i])) : null;
    abreItem(i, p && p[1] < 95 ? p[0] : 0);
    return true;
  }
  function tocaPedido(p) {
    const veio = modo === 'atras' && item && endereco(p.tipo, p.itens[p.i]) === endereco(p.tipo, item);
    pedido = p;
    modo = 'cheio';
    if (window.EuroplayTelas && EuroplayTelas.soltaConexao) EuroplayTelas.soltaConexao();   // capas e trechos do adulto soltam a conexão da lista
    sala.className = 'cheio';
    sala.hidden = false;
    video.controls = false;
    video.muted = false;
    video.style.objectFit = preenche ? 'cover' : 'contain';
    // Tela cheia quando o navegador deixa (o iPhone não deixa: lá o player já cobre a tela). O filme segue o jeito que o celular está, em pé ou deitado.
    if (sala.requestFullscreen && !document.fullscreenElement) sala.requestFullscreen().catch(() => {});
    // O "voltar" do navegador fecha o vídeo e não mexe nas telas de trás.
    if (!(history.state && history.state.sala)) history.pushState(Object.assign({}, history.state, { sala: 1 }), '');
    if (veio) { item = p.itens[p.i]; abreItemSemCarregar(); tocaVideo(); } else abreItem(p.i, p.pos || 0);
    sala.focus();
  }
  function abreItemSemCarregar() {
    $('.nome-sala').textContent = item.n || pedido.nome;
    botoesSala();
    painelSala();
    atualizaSala();
    mostraBarra();
  }
  function fecha() {
    guardaPosicao();
    manda();
    para();
    if (window.EuroplayTelas && EuroplayTelas.retomaAd && !document.documentElement.classList.contains('com-janela')) EuroplayTelas.retomaAd();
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
    painelSala();
    $('.seguinte-sala').hidden = true;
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
    video.style.objectFit = '';
    carrega(endereco(p.tipo, p.item), p.pos || 0);
  }
  function paraPrevia() { if (modo === 'atras') para(); }

  const telaCheia = () => {
    if (!sala.requestFullscreen && video.webkitEnterFullscreen) { video.webkitEnterFullscreen(); return; }   // iPhone: o player do próprio aparelho
    (document.fullscreenElement ? document.exitFullscreen() : sala.requestFullscreen()).catch(() => {});
  };
  // Player girado (iPhone em pé): a barra de tempo fica na vertical da tela, então o arrasto é medido em pé.
  const girado = () => sala.classList.contains('gira') && matchMedia('(orientation: portrait)').matches;
  const barraSala = $('.barra-sala', sala);
  const arrastaGirado = e => {
    if (!girado()) return;
    e.preventDefault();
    const r = barraSala.getBoundingClientRect(), t = e.touches[0];
    barraSala.value = Math.round(Math.max(0, Math.min(1, (t.clientY - r.top) / r.height)) * 1000);
    barraSala.dispatchEvent(new Event('input', { bubbles: true }));
  };
  barraSala.addEventListener('touchstart', arrastaGirado, { passive: false });
  barraSala.addEventListener('touchmove', arrastaGirado, { passive: false });
  barraSala.addEventListener('touchend', e => { if (girado()) { e.preventDefault(); barraSala.dispatchEvent(new Event('change', { bubbles: true })); } }, { passive: false });
  sala.addEventListener('click', e => {
    if (!tocando()) return;
    mostraBarra();
    const b = e.target.closest('[data-sala]'), vai = e.target.closest('[data-vai]'), vel = e.target.closest('[data-vel]');
    if (vai) { const i = +vai.dataset.vai; painelSala(); if (i !== pedido.i) { guardaPosicao(); const p = pedido.tipo === 'serie' ? vale(chaveEp(pedido.nome, pedido.itens[i])) : null; abreItem(i, p && p[1] < 95 ? p[0] : 0); } return; }
    if (vel) { video.playbackRate = +vel.dataset.vel; painelSala(); return; }
    if (e.target.closest('[data-preenche]')) { preenche = !preenche; video.style.objectFit = preenche ? 'cover' : 'contain'; painelSala(); return; }
    if (!b) { if (e.target === video || e.target.closest('.controles-sala') === e.target) { if (!$('.painel-sala').hidden) painelSala(); else if (sala.classList.contains('mexeu')) video.paused ? tocaVideo() : video.pause(); } return; }
    const o = b.dataset.sala;
    if (o === 'volta') fecha();
    else if (o === 'inicio') { video.currentTime = 0; tocaVideo(); }
    else if (o === 'pausa') video.paused ? tocaVideo() : video.pause();
    else if (o === 'lista' || o === 'opcoes') painelSala($('.painel-sala').hidden ? o : null);
    else if (o === 'fechapainel') painelSala();
    else if (o === 'som') video.muted = !video.muted;
    else if (o === 'favorito') {
      // Mesmo lugar do + da janela: filmes e séries em Minha lista; adulto só nos Favoritos do adulto.
      const t = EuroplayTelas.titulo(pedido.id), sim = !pedido.naLista;
      if (!t) return;
      EuroplayTelas.favorita(t, sim);
      pedido.naLista = sim;
      b.innerHTML = sim ? IS.feito : IS.somar; b.setAttribute('aria-pressed', sim); b.setAttribute('aria-label', favoritoSala());
      document.querySelectorAll(`[data-lista-pc="${t.id}"], [data-lista="${t.id}"]`).forEach(x => x.setAttribute('aria-pressed', sim));
      aviso(sim ? (t.adulto ? 'Guardado nos favoritos do adulto' : 'Guardado na sua lista') : (t.adulto ? 'Tirado dos favoritos do adulto' : 'Tirado da sua lista'));
    }
    else if (o === 'cheia') telaCheia();
    else if (o === 'tv') transmite();
    else proximo(+o);
  });
  sala.addEventListener('dblclick', e => { if (e.target === video || e.target.matches('.controles-sala')) telaCheia(); });
  sala.addEventListener('mousemove', mostraBarra);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && tocando()) mostraBarra(); });
  // Com o vídeo aberto, as teclas são dele: as telas de trás não andam.
  addEventListener('keydown', e => {
    if (!tocando()) return;
    e.stopImmediatePropagation();
    mostraBarra();
    const k = e.key;
    const noPainel = !$('.painel-sala').hidden, emBotao = e.target.closest && e.target.closest('button, input');
    if (k === 'Escape' || k === 'Backspace' || k === 'BrowserBack') { e.preventDefault(); if (noPainel) painelSala(); else if (!document.fullscreenElement) fecha(); }
    else if (noPainel) { if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const bs = [...$('.painel-sala').querySelectorAll('button')], i = bs.indexOf(document.activeElement); (bs[Math.min(bs.length - 1, Math.max(0, i + (k === 'ArrowDown' ? 1 : -1)))] || bs[0]).focus(); } }
    else if (k === ' ' || k === 'k' || k === 'Enter') { if (emBotao) return; e.preventDefault(); video.paused ? tocaVideo() : video.pause(); }
    else if (k === 'ArrowRight' || k === 'ArrowLeft') { if (pedido.tipo !== 'canal' && !(emBotao && e.target.type === 'range')) { e.preventDefault(); video.currentTime = Math.max(0, video.currentTime + (k === 'ArrowRight' ? 10 : -10)); } }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { if (pedido.tipo === 'canal') { e.preventDefault(); proximo(k === 'ArrowUp' ? -1 : 1); } else if (!emBotao) { e.preventDefault(); video.volume = Math.min(1, Math.max(0, video.volume + (k === 'ArrowUp' ? 0.1 : -0.1))); video.muted = false; } }
    else if (k === 'f') { e.preventDefault(); telaCheia(); }
    else if (k === 'm') { e.preventDefault(); video.muted = !video.muted; }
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
    detalhe: (chave, tipo, num, nome) => {
      listaPronta.then(() => (tipo === 'filme' && num ? infoDoFilme(num)
        : tipo === 'serie' ? infoDaSerie(num).catch(() => ({})).then(async i => ({ ...i, ...(await detalhe(tipo, num, nome)) }))
        : detalhe(tipo, num, nome))).then(d => diz('detalhe', { chave, d }), () => diz('detalhe', { chave, d: null }));
    },
    toca: j => {
      const p = JSON.parse(j);
      // Veio do "Assistir" da janela do título: continua do ponto em que o vídeo de cima estava.
      if (deJanela && deJanela.nome === p.nome && p.itens[p.i] && p.itens[p.i].id === deJanela.id) p.pos = deJanela.pos;
      deJanela = null;
      // Sem voltar no histórico: o player põe o dele agora, e um "voltar" atrasado o fecharia.
      if (modal) { fechaJanela(true); history.replaceState(Object.assign({}, history.state, { janela: 0 }), ''); }
      sobre = null; fechaCartao(); paraVideoPc();
      tocaPedido(p);
    },
    previa: j => previa(JSON.parse(j)),
    paraPrevia,
    // Prévia do canal na tela de canais ao vivo: toca dentro do quadro da direita (no app é o player nativo atrás da página).
    clipe: j => { const p = JSON.parse(j); if (p.alvo) previaCanal(p); else diz('clipe', -1); },
    paraClipe: () => paraPreviaCanal(),
    somPrevia: () => { comSom = !(canalPrev && !canalPrev.v.muted); localStorage.setItem('ep_som', comSom ? '1' : '0'); if (canalPrev) canalPrev.v.muted = !comSom; somDaPrevia(); },
    epg: (k, item) => {
      let it = {};
      try { it = JSON.parse(item); } catch (e) { /* sem canal */ }
      api('action=get_short_epg&limit=4&stream_id=' + enc(it.id || '')).then(r => diz('epg', { k, r }), () => diz('epg', { k, r: null }));
    },
    vitrine: () => {},
    perfis: () => { telaPerfis(false); },
    confereSenha: () => false,
    trailer: id => open('https://www.youtube.com/watch?v=' + enc(id), '_blank', 'noopener'),
    compartilha: txt => {
      const t = txt + ' ' + location.origin;
      if (navigator.share) navigator.share({ text: t }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => aviso('Copiado para mandar'), () => {});
    },
    /** Botão de transmitir da barra de cima. */
    escolheTv: () => {
      if (temAirplay && video.webkitShowPlaybackTargetPicker) { video.webkitShowPlaybackTargetPicker(); return; }
      if (temRemoto) aviso('Abra o filme e toque no ícone de transmitir no player. No Chrome também dá pelo menu (⋮) › Transmitir.', 7000);
      else aviso('Este navegador não transmite para a TV. Use o Chrome ou o Safari.', 6000);
    },
    tvEscolhida: () => '',
    endereco: (tipo, j) => endereco(tipo, JSON.parse(j)),
    abre: o => {
      if (o === 'recarrega') {
        sessionStorage.setItem('ep_atualiza', '1');
        location.reload();
      } else if (o === 'troca') {
        if (confirm('Sair desta conta e entrar com outro código?')) sai(s.usuario);
      } else aviso('Essa opção fica no app da TV e do celular.');
    },
  };

  // ---------------------------------------------------------------- perfis: os mesmos do app (nome e um dos 8 avatares)
  const QUEM = 'ep_perfil_' + s.usuario, MAXIMO = 4;
  const prefixoDe = n => n.trim().toLowerCase() + '/';
  const av = a => (a >= 0 && a <= 7 ? a : 0);
  const meuPerfil = () => perfisDoApp().find(p => prefixoDe(p.n) === px);
  const avatar = () => {
    const m = meuPerfil();
    if (m) return av(m.a);
    const a = vale('a:avatar'); return a >= 1 && a <= 8 ? a - 1 : 0;
  };
  function mostraAvatar() {
    document.querySelectorAll('img[src$="avatar.png"], img[data-avatar]').forEach(i => { i.dataset.avatar = 1; i.src = 'avatares/' + avatar() + '.png'; });
  }
  // Sem perfis vindos do app: um só, o da conta.
  const naTela = () => { const l = perfisDoApp(); return l.length ? l.map(p => ({ n: p.n, a: av(p.a) })) : [{ n: s.nome || s.usuario, a: avatar(), sozinho: true }]; };
  const gravaPerfis = l => poeCru('perfis', l.map(p => ({ n: p.n, a: av(p.a) })));

  const ICONE = {
    mais: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    lapis: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
    conta: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
    ajuda: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="12" cy="17" r="1" fill="currentColor"/></svg>',
    sair: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4H6v16h8M10.5 12H21M17 8l4 4-4 4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  let quem = null, janela = null;
  /** Tela "Quem está assistindo?". No começo devolve o perfil escolhido; aberta pelo ícone, troca de perfil. */
  function telaPerfis(comeco) {
    if (quem) return Promise.resolve();
    return new Promise(ok => {
      let gerenciando = false;
      quem = html(`<div class="quem" role="dialog" aria-modal="true" aria-labelledby="quem-titulo">
          <img class="quem-logo" src="img/logo.png" alt="Europlay">
          <div class="quem-meio"><h1 id="quem-titulo"></h1><div class="quem-lista"></div>
            <button class="quem-gerencia" data-gerencia></button>
            <div class="quem-opcoes"><button data-conta>${ICONE.conta}<span>Conta</span></button><button data-ajuda>${ICONE.ajuda}<span>Central de Ajuda</span></button><button data-sair>${ICONE.sair}<span>Sair do Europlay</span></button></div></div></div>`);
      document.documentElement.classList.add('com-quem');
      const desenha = foco => {
        const l = naTela();
        quem.classList.toggle('gerenciando', gerenciando);
        $('#quem-titulo', quem).textContent = gerenciando ? 'Gerenciar perfis' : 'Quem está assistindo?';
        $('.quem-lista', quem).innerHTML = l.map((p, i) => `<button class="quem-perfil" data-i="${i}" aria-label="${esc(p.n)}${gerenciando ? ' — editar' : ''}">
            <span class="quem-foto"><img src="avatares/${p.a}.png" alt=""><span class="quem-lapis">${ICONE.lapis}</span></span><span class="quem-nome">${esc(p.n)}</span></button>`).join('')
          + (l.length < MAXIMO && !gerenciando ? `<button class="quem-perfil quem-novo" data-novo><span class="quem-foto">${ICONE.mais}</span><span class="quem-nome">Adicionar perfil</span></button>` : '');
        $('.quem-gerencia', quem).innerHTML = gerenciando ? 'Concluído' : ICONE.lapis + '<span>Gerenciar perfis</span>';
        ($(foco || '[data-i]', quem) || $('[data-i]', quem)).focus();
      };
      const fecha = nome => { quem.remove(); quem = null; document.documentElement.classList.remove('com-quem'); ok(nome); };
      const escolhe = p => {
        const nome = p.sozinho ? null : p.n;
        if (comeco) { if (nome) localStorage.setItem(QUEM, nome); return fecha(nome); }
        if ((nome ? prefixoDe(nome) : '') === px) return fecha();
        localStorage.setItem(QUEM, nome || '');
        manda();
        location.replace(location.pathname + location.search);   // entra no outro perfil pelo início
      };
      quem.addEventListener('click', e => {
        const b = e.target.closest('[data-i]');
        if (b) { const p = naTela()[+b.dataset.i]; if (gerenciando) editaPerfil(p, () => desenha(`[data-i="${b.dataset.i}"]`)); else escolhe(p); }
        else if (e.target.closest('[data-novo]')) editaPerfil(null, () => desenha('[data-novo]'));
        else if (e.target.closest('[data-gerencia]')) { gerenciando = !gerenciando; desenha('[data-gerencia]'); }
        else if (e.target.closest('[data-conta]')) janelaConta();
        else if (e.target.closest('[data-ajuda]')) janelaAjuda();
        else if (e.target.closest('[data-sair]')) { if (confirm('Sair do Europlay neste navegador? Para voltar, entre de novo com o seu código.')) sai(s.usuario); }
      });
      quem.fechaComEsc = () => { if (gerenciando) { gerenciando = false; desenha(); } else if (!comeco) fecha(); };
      desenha(`[data-i="${Math.max(0, naTela().findIndex(p => (p.sozinho ? '' : prefixoDe(p.n)) === px))}"]`);
    });
  }

  /** Janela simples por cima da tela de perfis (Conta e Central de Ajuda). */
  function janelaInfo(titulo, corpo, foco) {
    const volta = document.activeElement;
    janela = html(`<div class="janela-perfil" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="caixa-perfil caixa-info">
        <h2>${esc(titulo)}</h2><div class="info-corpo">${corpo}</div>
        <div class="acoes-perfil"><button type="button" class="bt bt-claro" data-fecha>Fechar</button></div></div></div>`);
    const fecha = () => { janela.remove(); janela = null; if (volta && volta.focus) volta.focus(); };
    janela.fecha = fecha;
    janela.addEventListener('click', e => {
      if (e.target.closest('[data-fecha]') || e.target === janela) fecha();
      else if (e.target.closest('[data-recarrega]')) caixa.apaga('lista_' + s.usuario).then(() => location.reload());
    });
    ($(foco || '[data-fecha]', janela) || $('[data-fecha]', janela)).focus();
    return janela;
  }
  const linhaInfo = (rotulo, valor) => `<div class="info-linha"><span>${esc(rotulo)}</span><b>${valor}</b></div>`;
  function janelaConta() {
    const j = janelaInfo('Conta', linhaInfo('Usuário', esc(s.usuario)) + linhaInfo('Perfis', naTela().length + ' de ' + MAXIMO)
      + '<div class="info-servidor">' + linhaInfo('Plano', '<i class="info-carrega">carregando…</i>') + '</div>'
      + '<button type="button" class="bt info-bt" data-recarrega>Atualizar a lista de filmes e canais</button>');
    api('').then(r => {
      if (!j.isConnected) return;
      const u = r && r.user_info, onde = $('.info-servidor', j);
      if (!u) { onde.innerHTML = linhaInfo('Plano', 'não foi possível consultar agora'); return; }
      const fim = +u.exp_date ? new Date(u.exp_date * 1000) : null, dias = fim ? Math.ceil((fim - Date.now()) / 864e5) : null;
      onde.innerHTML = linhaInfo('Situação', u.status === 'Active' ? '<span class="info-ok">Ativo</span>' : esc(u.status || '—'))
        + linhaInfo('Vence em', fim ? esc(fim.toLocaleDateString('pt-BR')) + (dias >= 0 ? ` <small>(${dias === 1 ? 'falta 1 dia' : 'faltam ' + dias + ' dias'})</small>` : '') : 'sem data de vencimento')
        + (+u.max_connections ? linhaInfo('Telas ao mesmo tempo', esc(String(u.max_connections))) : '');
    });
  }
  function janelaAjuda() {
    const p = (t, x) => `<details class="info-duvida"><summary>${esc(t)}</summary><p>${x}</p></details>`;
    janelaInfo('Central de Ajuda',
      p('O filme ou canal não abre', 'Espere alguns segundos e tente de novo. Se continuar, abra Conta e toque em “Atualizar a lista de filmes e canais”.')
      + p('Fica travando ou carregando', 'Confira a sua internet: o ideal é pelo menos 15 Mbps para HD. Feche outros vídeos abertos no mesmo aparelho.')
      + p('Não acho um filme ou série', 'Use a busca (a lupa no alto). Se não aparecer, ele ainda não está no catálogo: fale com o suporte para pedir.')
      + p('O que fica salvo no meu perfil', 'Minha lista, o que você assistiu e onde parou. Tudo junta com o app da TV e do celular, no mesmo perfil.')
      + p('Assistir na TV ou no celular', 'Instale o app Europlay e entre com o mesmo acesso. Os perfis e o que você assistiu aparecem lá também.')
      + '<p class="info-suporte">Precisa de mais ajuda? Fale com o suporte de quem te vendeu o acesso.</p>', 'summary');
  }

  /** Janela para criar um perfil (p = null) ou trocar o avatar de um que já existe. */
  function editaPerfil(p, depois) {
    const l = naTela(), novo = !p;
    const livre = [0, 1, 2, 3, 4, 5, 6, 7].find(i => !l.some(x => x.a === i));
    let escolhido = novo ? (livre === undefined ? 0 : livre) : p.a;
    janela = html(`<div class="janela-perfil" role="dialog" aria-modal="true" aria-label="${novo ? 'Adicionar perfil' : 'Editar ' + esc(p.n)}"><form class="caixa-perfil">
        <h2>${novo ? 'Adicionar perfil' : esc(p.n)}</h2>
        ${novo ? '<input class="campo-perfil" name="nome" maxlength="20" autocomplete="off" placeholder="Nome" aria-label="Nome do perfil" required><p class="erro-perfil" role="alert"></p>' : ''}
        <p>Escolha o avatar</p>
        <div class="avatares">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<button type="button" data-av="${i}" aria-pressed="${i === escolhido}" aria-label="Avatar ${i + 1}"><img src="avatares/${i}.png" alt=""></button>`).join('')}</div>
        <div class="acoes-perfil"><button type="button" class="bt" data-fecha>Cancelar</button><button class="bt bt-claro">${novo ? 'Criar perfil' : 'Salvar'}</button></div>
      </form></div>`);
    const caixa = $('form', janela), fecha = () => { janela.remove(); janela = null; depois(); };
    janela.fecha = fecha;
    janela.addEventListener('click', e => {
      const b = e.target.closest('[data-av]');
      if (b) { escolhido = +b.dataset.av; janela.querySelectorAll('[data-av]').forEach(x => x.setAttribute('aria-pressed', x === b)); }
      else if (e.target.closest('[data-fecha]') || e.target === janela) fecha();
    });
    caixa.addEventListener('submit', e => {
      e.preventDefault();
      if (novo) {
        const nome = caixa.nome.value.trim().replace(/\s+/g, ' '), erro = $('.erro-perfil', caixa);
        if (!nome) { erro.textContent = 'Escreva um nome.'; return; }
        if (nome.includes('/')) { erro.textContent = 'O nome não pode ter "/".'; return; }
        if (l.some(x => x.n.trim().toLowerCase() === nome.toLowerCase())) { erro.textContent = 'Já existe um perfil com esse nome.'; return; }
        // O perfil da conta (sem nome) vira o primeiro da lista, com o que já estava marcado nele.
        gravaPerfis([...l.map(x => ({ n: x.n, a: x.a })), { n: nome, a: escolhido }]);
      } else if (p.sozinho) {
        poe('a:avatar', escolhido + 1);
      } else {
        gravaPerfis(l.map(x => (x.n === p.n ? { n: x.n, a: escolhido } : x)));
      }
      mostraAvatar();
      fecha();
    });
    (novo ? caixa.nome : $('[aria-pressed="true"]', janela)).focus();
  }

  // Com a janela do título aberta, as setas não mexem nas telas de trás; Esc fecha.
  addEventListener('keydown', e => {
    if (!modal || tocando() || quem || janela) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.key === 'Backspace' && e.target.tagName !== 'INPUT') { e.preventDefault(); fechaJanela(); }
  }, true);
  // Com a tela de perfis aberta, as teclas são dela: as telas de trás não andam.
  addEventListener('keydown', e => {
    if (!quem && !janela) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (janela) janela.fecha(); else quem.fechaComEsc(); return; }
    if (!e.key.startsWith('Arrow') || (e.target.tagName === 'INPUT' && /Left|Right/.test(e.key))) return;
    const camada = janela || quem, bts = [...camada.querySelectorAll('button')].filter(b => b.offsetWidth);
    const i = bts.indexOf(document.activeElement), d = /Right|Down/.test(e.key) ? 1 : -1;
    e.preventDefault();
    (bts[i < 0 ? 0 : (i + d + bts.length) % bts.length] || bts[0]).focus();
  }, true);

  // ---------------------------------------------------------------- quem está assistindo
  function usaPerfil(nome) {
    px = nome ? prefixoDe(nome) : '';
    conta.perfil = nome || s.nome || s.usuario;
    conta.idPerfil = s.usuario + (nome ? '/' + nome : '');
    // O que foi marcado no site antes dos perfis vai para o primeiro perfil da lista, sem passar por cima de nada.
    const MUDOU = 'ep_mudou_' + s.usuario, l = perfisDoApp();
    if (px && l.length && prefixoDe(l[0].n) === px && !localStorage.getItem(MUDOU)) {
      for (const k of Object.keys(marcas)) {
        if (!SEM_PERFIL.test(k) || k.startsWith('a:') || k.startsWith('e:') || marcas[px + k]) continue;   // episódios antigos usavam outra chave
        marcas[px + k] = sujas[px + k] = { v: marcas[k].v, em: 2 };
      }
      localStorage.setItem(MUDOU, 1);
      salva(); manda();
    }
    mostraAvatar();
  }
  function quemAssiste() {
    const l = perfisDoApp(), salvo = localStorage.getItem(QUEM);
    if (!l.length) return Promise.resolve(null);
    const ja = l.find(p => p.n === salvo);
    if (ja) return Promise.resolve(ja.n);
    if (l.length === 1) return Promise.resolve(l[0].n);
    return telaPerfis(true);
  }
  mostraAvatar();

  // ---------------------------------------------------------------- dados do filme no servidor (sinopse, capa larga, trailer)
  const texto = (i, ...k) => { for (const x of k) if (i[x] != null && String(i[x]).trim() && String(i[x]) !== 'null') return String(i[x]).trim(); return ''; };
  async function infoDoFilme(num) {
    const base = (lista && lista.base) || credenciais.base;
    const url = semHttps(`${base}/player_api.php?username=${enc(credenciais.u)}&password=${enc(credenciais.p)}&action=get_vod_info&vod_id=${enc(num)}`);
    for (let n = 0; n < 4; n++) {   // o servidor às vezes responde 404 e na tentativa seguinte responde certo
      try { const r = await fetch(url); if (r.ok) { const i = (await r.json()).info || {}, f = Array.isArray(i.backdrop_path) ? i.backdrop_path[0] : i.backdrop_path;
        return { fundo: /^https?:/.test(f || '') ? f : '', sinopse: texto(i, 'plot', 'description'), elenco: texto(i, 'cast', 'actors'), direcao: texto(i, 'director'), genero: texto(i, 'genre'),
          data: texto(i, 'releasedate', 'releaseDate', 'release_date'), dur: +i.duration_secs || 0, trailer: texto(i, 'youtube_trailer'), tmdb: texto(i, 'tmdb_id', 'tmdb'), idade: texto(i, 'mpaa_rating', 'age', 'rating_mpaa') }; } } catch (e) { /* tenta de novo */ }
      await new Promise(ok => setTimeout(ok, 350 * (n + 1)));
    }
    return {};
  }
  // Séries: a lista M3U só traz o cartaz em pé. A imagem larga, a sinopse e o trailer vêm do servidor,
  // pedindo só a categoria da série (o nome da categoria é o mesmo grupo da M3U), e não as 7 mil séries de uma vez.
  const simples = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(\d{4}\)|\[[^\]]*\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  async function api(q) {
    const base = (lista && lista.base) || credenciais.base;
    const url = semHttps(`${base}/player_api.php?username=${enc(credenciais.u)}&password=${enc(credenciais.p)}&${q}`);
    for (let n = 0; n < 5; n++) {
      try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* tenta de novo */ }
      await new Promise(ok => setTimeout(ok, 350 * (n + 1)));
    }
    return null;
  }
  let categoriasSeries;
  const seriesDaCategoria = {};
  async function infoDaSerie(num) {
    const s = lista && lista.c.series.find(x => x[3] === num);
    if (!s) return {};
    categoriasSeries = categoriasSeries || api('action=get_series_categories').then(l => Array.isArray(l) ? l : (categoriasSeries = null, []));
    const grupo = simples(lista.c.gruposSeries[s[0]]), cat = (await categoriasSeries).find(c => simples(c.category_name) === grupo);
    if (!cat) return {};
    const k = cat.category_id;
    seriesDaCategoria[k] = seriesDaCategoria[k] || api('action=get_series&category_id=' + enc(k)).then(l => Array.isArray(l) ? l : (delete seriesDaCategoria[k], []));
    const l = await seriesDaCategoria[k], nome = simples(s[1]);
    const i = l.find(x => simples(x.name) === nome) || l.find(x => simples(x.title) === nome) || l.find(x => simples(x.name).startsWith(nome + ' '));
    if (!i) return {};
    const f = Array.isArray(i.backdrop_path) ? i.backdrop_path[0] : i.backdrop_path;
    return { fundo: /^https?:/.test(f || '') ? f : '', sinopse: texto(i, 'plot'), elenco: texto(i, 'cast'), direcao: texto(i, 'director'), genero: texto(i, 'genre'),
      data: texto(i, 'releaseDate', 'release_date'), trailer: texto(i, 'youtube_trailer') };
  }
  const idYoutube = s => ((s || '').match(/(?:v=|be\/|embed\/|^)([\w-]{11})(?![\w-])/) || [])[1];

  // ---------------------------------------------------------------- computador: trailer no destaque, cartaz que cresce e janela do título
  const E = () => window.EuroplayTelas || {};
  const MOUSE = matchMedia('(hover: hover) and (pointer: fine)');
  const noPc = () => MOUSE.matches && innerWidth >= 900;
  const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICO = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>',
    mais: SVG('M12 5v14M5 12h14'), feito: SVG('M5 12.5l4.5 4.5L19 7.5'), abre: SVG('M6 9l6 6 6-6'), fecha: SVG('M6 6l12 12M18 6L6 18'),
    som: SVG('M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'),
    mudo: SVG('M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5'),
    filme: SVG('M4 5h16v14H4zM8 5v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4'),
  };
  let comSom = localStorage.getItem('ep_som') !== '0', ativa = null;
  const naLista = t => vale('f:' + t.tipo + ':' + t.nome) === 1;
  function atualizaSom() {
    const mudo = ativa ? ativa.estaMudo() : !comSom;
    document.querySelectorAll('[data-som]').forEach(b => { b.innerHTML = mudo ? ICO.mudo : ICO.som; b.setAttribute('aria-label', mudo ? 'Ligar o som' : 'Tirar o som'); });
  }
  function paraVideoPc() { if (ativa) { const a = ativa; ativa = null; a.para(); } window.seguraBanner = false; }

  /** O próprio filme tocando dentro de "onde": de um ponto qualquer (cartaz e destaque) ou de onde o Assistir começaria (janela). */
  function clipe(t, onde, aleatorio) {
    const p = E().montaPedido(t);
    if (!p) return null;
    const it = p.itens[p.i], url = endereco(t.tipo, it);
    if (/\.m3u8(\?|$)/.test(url)) return null;
    const v = document.createElement('video');
    v.playsInline = true; v.preload = 'auto'; v.muted = !comSom;
    v.addEventListener('loadedmetadata', () => {
      if (aleatorio && isFinite(v.duration) && v.duration > 240) v.currentTime = Math.floor(v.duration * (0.12 + Math.random() * 0.6));
      else if (!aleatorio && p.pos > 5) v.currentTime = p.pos;
    }, { once: true });
    // Só aparece com imagem de verdade na tela: no celular, um vídeo num formato que ele não decodifica
    // "toca" só o som, e a camada ficava preta por cima da capa.
    const aparece = () => { onde.classList.add('vivo'); atualizaSom(); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(aparece);
    else v.addEventListener('playing', () => { if (v.videoWidth > 0) aparece(); });
    v.addEventListener('error', () => { onde.classList.remove('vivo'); });
    v.src = url;
    onde.append(v);
    v.play().catch(() => { v.muted = true; atualizaSom(); v.play().catch(() => {}); });
    return { t, p, v, para() { onde.classList.remove('vivo'); v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, mudo(b) { v.muted = b; }, estaMudo: () => v.muted, agora: () => v.currentTime };
  }

  let ytPronto = null;
  const carregaYT = () => ytPronto || (ytPronto = new Promise((ok, erro) => {
    window.onYouTubeIframeAPIReady = ok;
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; sc.onerror = erro; document.head.append(sc);
  }));
  /** Trailer do YouTube, sem controles, cobrindo "onde". fim(erro) quando acaba ou não abre. */
  function trailer(onde, id, fim) {
    let pl = null, morto = false;
    const obj = { para() { morto = true; onde.classList.remove('vivo'); try { pl && pl.destroy(); } catch (e) { /* já foi */ } onde.textContent = ''; },
      mudo(b) { if (pl && pl.mute) { if (b) pl.mute(); else pl.unMute(); } }, estaMudo: () => (pl && pl.isMuted ? pl.isMuted() : !comSom), agora: () => 0 };
    carregaYT().then(() => {
      if (morto) return;
      const div = document.createElement('div'); onde.append(div);
      pl = new window.YT.Player(div, { videoId: id, host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, mute: comSom ? 0 : 1 },
        events: {
          onReady: e => { if (comSom) e.target.unMute(); e.target.playVideo(); setTimeout(() => { if (!morto && e.target.getPlayerState() !== 1) { e.target.mute(); e.target.playVideo(); } atualizaSom(); }, 1500); },
          onStateChange: e => { if (e.data === 1) { onde.classList.add('vivo'); atualizaSom(); } else if (e.data === 0 && !morto) fim(false); },
          onError: () => { if (!morto) fim(true); },
        } });
    }, () => { if (!morto) fim(true); });
    return obj;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-som]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const mudo = ativa ? !ativa.estaMudo() : comSom;
    comSom = !mudo; localStorage.setItem('ep_som', comSom ? '1' : '0');
    if (ativa) ativa.mudo(mudo);
    atualizaSom();
  }, true);

  // ---- destaque: trailer (ou um trecho do filme) com som, como na Netflix
  let bannerId = '', relogioBanner = 0, fimBanner = 0;
  function bannerVisivel(area) { const r = area.getBoundingClientRect(); return r.bottom > innerHeight * 0.35 && r.top < innerHeight * 0.5; }
  function ocupado() { return !!(quem || janela || modal || cartao || tocando() || document.hidden); }
  setInterval(() => {
    const area = $('.banner'), a = area && $('[data-assiste]', area), id = a && a.dataset.toca;
    const noBanner = ativa && ativa.ondeBanner;
    if (!noPc() || !area || !id) { if (noBanner) paraVideoPc(); bannerId = ''; return; }
    // Tela grande: a imagem larga do destaque troca pela de resolução original assim que ela termina de carregar.
    if (innerWidth * devicePixelRatio > 1400) area.querySelectorAll('img.larga:not([data-hd])').forEach(im => {
      im.dataset.hd = 1;
      const hd = im.src.replace(/(image\.tmdb\.org\/t\/p\/)w\d+\//, '$1original/');
      if (hd !== im.src) { const pre = new Image(); pre.onload = () => { im.src = hd; }; pre.src = hd; }
    });
    if (noBanner && (id !== bannerId || !bannerVisivel(area) || ocupado())) { paraVideoPc(); area.classList.remove('com-video'); if (id === bannerId) bannerId = 'parou:' + id; return; }
    if (bannerId === 'parou:' + id && bannerVisivel(area) && !ocupado()) bannerId = '';   // voltou: toca de novo
    if (id === bannerId || bannerId === 'parou:' + id || ativa) return;
    bannerId = id;
    clearTimeout(relogioBanner);
    relogioBanner = setTimeout(() => comecaBanner(area, E().titulo(id)), 2200);
  }, 600);
  async function comecaBanner(area, t) {
    if (!t || !area.isConnected || ativa || ocupado() || !bannerVisivel(area) || t.tipo === 'canal') return;
    if (!t.det) await Dados.detalhe(t);
    if (!area.isConnected || ativa || bannerId !== t.id || ocupado()) return;
    let camada = $('.trailer-banner', area);
    if (!camada) { camada = document.createElement('div'); camada.className = 'trailer-banner'; $('.cenas', area).append(camada); }
    if (!$('.banner > [data-som]')) area.insertAdjacentHTML('beforeend', '<button class="bt-som" data-som></button>');
    const acaba = () => { if (ativa && ativa.ondeBanner) { paraVideoPc(); area.classList.remove('com-video'); } };
    const yt = t.det && idYoutube(t.det.trailer);
    const usaClipe = () => {
      const c = clipe(t, camada, true);
      if (c) {
        c.ondeBanner = true; ativa = c; clearTimeout(fimBanner);
        fimBanner = setTimeout(() => { if (ativa === c) acaba(); }, 45000);
        // Sem imagem em 8 s: desiste e volta para a capa, e o destaque segue girando.
        setTimeout(() => { if (ativa === c && !camada.classList.contains('vivo')) { acaba(); window.seguraBanner = false; } }, 8000);
      }
      return c;
    };
    window.seguraBanner = true;
    if (yt) { const y = trailer(camada, yt, erro => { if (ativa !== y) return; paraVideoPc(); if (erro) { window.seguraBanner = true; usaClipe(); } else area.classList.remove('com-video'); }); y.ondeBanner = true; ativa = y;
      setTimeout(() => { if (ativa === y && !camada.classList.contains('vivo')) { paraVideoPc(); window.seguraBanner = true; if (!usaClipe()) { window.seguraBanner = false; area.classList.remove('com-video'); } } }, 8000); }
    else if (!usaClipe()) { window.seguraBanner = false; return; }
    area.classList.add('com-video');
    atualizaSom();
  }

  // ---- cartaz que cresce com o mouse por cima e toca um trecho do filme
  let cartao = null, sobre = null, relogioCartao = 0, relogioFecha = 0;
  const idDe = a => a.dataset.id || (a.getAttribute('href') || '').split('/')[2];
  /* Olha onde o mouse está a cada movimento (não só ao entrar): se a abertura foi cancelada
     (página mudando, janela aberta, cartaz saindo da tela), mexer o mouse em cima tenta de novo. */
  const CARTAZ = 'a.item[data-id], a.cartaz[href^="#/titulo/"]';
  function olha(e) {
    if (!noPc() || e.pointerType !== 'mouse' || modal || quem || tocando()) return;
    if (cartao && cartao.contains(e.target)) { clearTimeout(relogioFecha); return; }
    const a = e.target.closest && e.target.closest(CARTAZ);
    if (a && a === sobre) { clearTimeout(relogioFecha); if (!cartao && !relogioCartao) relogioCartao = setTimeout(() => abreCartao(a), 650); return; }
    clearTimeout(relogioCartao); relogioCartao = 0;
    if (a) { fechaCartao(); sobre = a; relogioCartao = setTimeout(() => abreCartao(a), 650); }
    else if (sobre || cartao) { clearTimeout(relogioFecha); relogioFecha = setTimeout(() => { sobre = null; fechaCartao(); }, 160); }
  }
  document.addEventListener('pointerover', olha);
  document.addEventListener('pointermove', olha, { passive: true });
  // Com o seletor (teclado ou controle) parado num filme, a prévia abre do mesmo jeito.
  document.addEventListener('focusin', e => {
    if (!noPc() || modal || quem || tocando() || !document.body.classList.contains('teclas')) return;
    const a = e.target.closest && e.target.closest(CARTAZ);
    clearTimeout(relogioCartao); relogioCartao = 0;
    if (!a) { if (cartao && !cartao.contains(e.target)) { sobre = null; fechaCartao(); } return; }
    if (a === sobre && cartao) return;
    fechaCartao(); sobre = a; relogioCartao = setTimeout(() => abreCartao(a), 650);
  });
  addEventListener('scroll', () => { if (cartao) { sobre = null; fechaCartao(); } }, { passive: true });
  function fechaCartao() {
    clearTimeout(relogioCartao); relogioCartao = 0;
    if (!cartao) return;
    if (ativa && ativa.ondeCartao) paraVideoPc();
    const c = cartao; cartao = null;
    c.classList.remove('aberto');
    setTimeout(() => c.remove(), 200);
  }
  async function abreCartao(a) {
    relogioCartao = 0;
    const t = E().titulo(idDe(a));
    if (!t || t.tipo === 'canal' || !a.isConnected || modal || tocando()) return;
    const r = ($('.quadro', a) || a).getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const w = Math.round(Math.min(Math.max(r.width * 2, 300), 400)), h = Math.round(w * 9 / 16) + 120;
    const left = Math.min(Math.max(r.left + r.width / 2 - w / 2, 12), innerWidth - w - 12), top = Math.min(Math.max(r.top + r.height / 2 - h / 2, 70), innerHeight - h - 12);
    if (ativa && !ativa.ondeCartao) { if (ativa.ondeBanner) bannerId = 'parou:' + bannerId; paraVideoPc(); const ar = $('.banner'); if (ar) ar.classList.remove('com-video'); }
    cartao = html(`<div class="cartao-pc" style="left:${left}px;top:${top}px;width:${w}px;transform-origin:${r.left + r.width / 2 - left}px ${r.top + r.height / 2 - top}px;--de:${(r.width / w).toFixed(3)}">
        <div class="cartao-midia" data-abre-pc="${t.id}"><img alt="" src="${esc(t.det && t.det.fundo ? Dados.tam(t.det.fundo, 780) : t.img ? Dados.tam(t.img, 342) : '')}" class="${t.det && t.det.fundo ? '' : 'em-pe-pc'}"><div class="cartao-video"></div>
          <b class="forte cartao-nome">${esc(t.titulo)}</b><button class="bt-som" data-som></button></div>
        <div class="cartao-info"><div class="cartao-acoes">
          <button class="redondo claro" data-toca="${t.id}" aria-label="Assistir">${ICO.play}</button>
          <button class="redondo" data-lista-pc="${t.id}" aria-pressed="${naLista(t)}" aria-label="Minha lista">${naLista(t) ? ICO.feito : ICO.mais}</button>
          <button class="redondo direita" data-abre-pc="${t.id}" aria-label="Mais informações">${ICO.abre}</button></div>
          <p class="cartao-dados">${E().dados(t, true)}</p></div></div>`);
    atualizaSom();
    requestAnimationFrame(() => requestAnimationFrame(() => cartao && cartao.classList.add('aberto')));
    const este = cartao;
    if (!t.det) await Dados.detalhe(t);
    if (cartao !== este) return;
    if (t.det && t.det.fundo) { const im = $('.cartao-midia img', este); im.src = Dados.tam(t.det.fundo, 780); im.className = ''; }
    $('.cartao-dados', este).innerHTML = E().dados(t, true);
    const c = clipe(t, $('.cartao-video', este), true);
    if (c && cartao === este) { c.ondeCartao = true; ativa = c; } else if (c) c.para();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lista-pc]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const t = E().titulo(b.dataset.listaPc), sim = !naLista(t);
    E().favorita(t, sim);
    document.querySelectorAll(`[data-lista-pc="${t.id}"]`).forEach(x => { x.setAttribute('aria-pressed', sim); x.innerHTML = sim ? ICO.feito : ICO.mais; });
    aviso(sim ? 'Guardado na sua lista' : 'Tirado da sua lista');
  }, true);

  // ---- janela do título por cima da página, com o filme já tocando no alto
  let modal = null, deJanela = null;
  // Ao girar o celular, o Safari às vezes deixa um pedaço da tela antiga (um bloco branco) onde estava um vídeo: redesenha os vídeos e a página.
  let deitadoAgora = innerWidth > innerHeight;
  addEventListener('resize', () => {
    const d = innerWidth > innerHeight;
    if (d === deitadoAgora) return;
    deitadoAgora = d;
    setTimeout(() => {
      document.querySelectorAll('video').forEach(v => { if (v.closest('#sala.cheio')) return; v.style.display = 'none'; void v.offsetWidth; v.style.display = ''; });
      const y = scrollY; scrollTo(0, y + 1); scrollTo(0, y);
    }, 350);
  });
  document.addEventListener('click', e => {
    const ab = e.target.closest('[data-abre-pc]'), a = !ab && e.target.closest('a[href^="#/titulo/"]');
    if (!ab && (!a || a.hasAttribute('data-toca'))) return;
    const id = ab ? ab.dataset.abrePc : a.getAttribute('href').split('/')[2], t = E().titulo(id);
    if (!t || t.tipo === 'canal') return;
    e.preventDefault(); e.stopPropagation();
    abreJanela(t);
  }, true);
  async function abreJanela(t) {
    sobre = null; fechaCartao(); paraVideoPc();
    if (E().soltaConexao) E().soltaConexao();   // um vídeo por vez: as capas do adulto esperam a janela fechar
    const ar = $('.banner'); if (ar) ar.classList.remove('com-video');
    if (!modal) {
      modal = html('<div class="janela-titulo" role="dialog" aria-modal="true"><div class="jt-caixa"></div></div>');
      document.documentElement.classList.add('com-janela');
      modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-fecha-pc]')) fechaJanela(); });
      history.pushState(Object.assign({}, history.state, { janela: 1 }), '');
    }
    modal.scrollTop = 0;
    desenhaJanela(t);
    if (!t.det) { await Dados.detalhe(t); if (modal && modal.dataset.id === t.id) desenhaJanela(t); }
    if (!modal || modal.dataset.id !== t.id) return;
    const c = clipe(t, $('.jt-video', modal), false);
    if (!c) return;
    c.ondeJanela = true; ativa = c;
    // A conexão que a capa usava pode demorar um pouco para soltar no servidor: tenta de novo uma vez.
    c.v.addEventListener('error', () => setTimeout(() => { if (ativa === c && modal && modal.dataset.id === t.id) { c.v.src = c.v.getAttribute('src'); c.v.play().catch(() => {}); } }, 1500), { once: true });
  }
  function fechaJanela(daHistoria) {
    if (!modal) return;
    if (ativa && ativa.ondeJanela) paraVideoPc();
    // Sai descendo (no celular desce a folha inteira) em vez de sumir de uma vez.
    const sai = modal; modal = null;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) sai.remove();
    else { sai.classList.add('saindo'); setTimeout(() => sai.remove(), 270); }
    document.documentElement.classList.remove('com-janela');
    if (E().retomaAd && !tocando()) E().retomaAd();
    if (bannerId.startsWith('parou:')) bannerId = bannerId.slice(6) === bannerId ? '' : 'parou:' + bannerId.slice(6);
    if (!daHistoria && history.state && history.state.janela) history.back();
  }
  addEventListener('popstate', () => { if (modal && !(history.state && history.state.janela) && !tocando()) fechaJanela(true); });
  let tempJanela = {};
  /** Adulto: os da mesma categoria com mais palavras do nome em comum (a mesma série de cenas, o mesmo estúdio), os com capa antes. */
  function adultosParecidos(t) {
    const pal = x => new Set(x.titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(xxx|cena|vol|com|the|and|2160p|1080p|720p)$/.test(w)));
    const minhas = pal(t), capa = x => E().capaAd && E().capaAd(x) ? 1 : 0;
    return E().grupo(t.tipo, t.grupo).filter(x => x !== t && x.adulto)
      .map(x => { let n = 0; pal(x).forEach(w => { if (minhas.has(w)) n++; }); return { x, n: n * 2 + capa(x) }; })
      .sort((a, b) => b.n - a.n).slice(0, 12).map(o => o.x);
  }
  const cartaoParecidoAd = x => { const c = E().capaAd ? E().capaAd(x) : '';
    return `<a href="#/titulo/${x.id}" class="jt-parecido ad" data-foto="${x.id}"><span class="ad-quadro">${c ? `<img class="ad-img cheia" src="${esc(c)}" alt="" loading="lazy">` : ''}</span><b>${esc(x.titulo)}</b></a>`; };
  function desenhaJanela(t) {
    const d = t.det || {}, serie = t.tipo === 'serie', eps = d.episodios || [], parada = serie ? E().paradaEm(t) : null;
    const temps = [...new Set(eps.map(x => x.temp))], tAberta = tempJanela[t.id] != null && temps.includes(tempJanela[t.id]) ? tempJanela[t.id] : parada ? parada.temp : temps[0];
    const continua = serie ? !!parada : !!(E().visto(t.id) && E().visto(t.id).seg);
    const parecidos = t.adulto ? adultosParecidos(t) : E().grupo(t.tipo, t.grupo).filter(x => x !== t && E().limpo(x) && x.img).slice(0, 12);
    const linha = (rot, v) => v ? `<p><span>${rot}:</span> ${esc(v)}</p>` : '';
    const capaAd = t.adulto && E().capaAd ? E().capaAd(t) : '';
    const fundo = d.fundo ? Dados.tam(d.fundo, 1280) : capaAd || (t.img && !t.adulto ? Dados.tam(t.img, 500) : '');
    modal.dataset.id = t.id;
    $('.jt-caixa', modal).innerHTML = `<button class="redondo jt-fecha" data-fecha-pc aria-label="Fechar">${ICO.fecha}</button>
      <div class="jt-midia"><img class="jt-fundo ${d.fundo || capaAd ? '' : 'em-pe-pc'}" src="${esc(fundo)}" alt=""><div class="jt-video"></div>
        <div class="jt-topo"><h2 class="forte jt-nome${t.adulto || t.titulo.length > 38 ? ' pequeno' : ''}">${esc(t.titulo)}</h2>
          <div class="jt-acoes"><button class="bt jt-assistir" data-assistir-pc>${ICO.play}<span>${continua ? 'Continuar' : 'Assistir'}</span></button>
            <button class="redondo" data-lista-pc="${t.id}" aria-pressed="${naLista(t)}" aria-label="Minha lista">${naLista(t) ? ICO.feito : ICO.mais}</button>
            ${idYoutube(d.trailer) ? `<button class="redondo" data-trailer="${idYoutube(d.trailer)}" aria-label="Ver o trailer">${ICO.filme}</button>` : ''}</div></div>
        <button class="bt-som" data-som></button></div>
      <div class="jt-corpo"><div class="jt-col"><p class="jt-dados">${E().dados(t, true)}</p>
          ${d.sinopse ? `<p class="jt-sinopse">${esc(d.sinopse)}</p>` : t.det ? '' : '<p class="jt-sinopse jt-carregando">Carregando…</p>'}</div>
        <div class="jt-lado">${linha('Elenco', d.elenco && d.elenco.split(/\s*,\s*/).slice(0, 5).join(', '))}${linha('Gêneros', d.genero || t.grupo)}${linha('Direção', d.direcao)}</div></div>
      ${serie && eps.length ? `<section class="jt-eps"><div class="jt-eps-topo"><h3>Episódios</h3>${temps.length > 1 ? `<select class="jt-temp" aria-label="Temporada">${temps.map(n => `<option value="${n}" ${n === tAberta ? 'selected' : ''}>${n ? 'Temporada ' + n : 'Especiais'}</option>`).join('')}</select>` : `<span>${tAberta ? 'Temporada ' + tAberta : ''}</span>`}</div>
        ${eps.map((x, i) => x.temp !== tAberta ? '' : `<button class="jt-ep ${x === parada ? 'agora' : ''}" data-toca="${t.id}" data-ep="${i}"><span class="jt-num">${x.num}</span>
          <span class="jt-foto">${x.img ? `<img src="${esc(Dados.tam(x.img, 342))}" alt="" loading="lazy">` : ''}${x.pro ? E().barrinha(x.pro) : ''}</span>
          <span class="jt-ep-txt"><b>${esc(x.t.replace(/^.*?\bS\d+\s*E\d+\s*-?\s*/i, '') || 'Episódio ' + x.num)}</b>${x.dur ? `<small>${E().minutos(x.dur)}</small>` : ''}${x.sinopse ? `<span>${esc(x.sinopse)}</span>` : ''}</span></button>`).join('')}</section>` : ''}
      ${parecidos.length ? `<section class="jt-parecidos"><h3>Títulos semelhantes</h3><div class="jt-grade${t.adulto ? ' ad' : ''}">${parecidos.map(x => t.adulto ? cartaoParecidoAd(x) : `<a href="#/titulo/${x.id}" class="jt-parecido"><img src="${esc(Dados.tam(x.img, 342))}" alt="" loading="lazy"><b>${esc(x.titulo)}</b></a>`).join('')}</div></section>` : ''}`;
    if (t.adulto && E().pintaCapas) E().pintaCapas(modal);
    if (t.adulto && E().perguntaNuvem) parecidos.forEach(x => E().perguntaNuvem(x));   // capas que faltam vêm do banco quando chegam
    const sel = $('.jt-temp', modal);
    if (sel) sel.onchange = () => { tempJanela[t.id] = +sel.value; const v = ativa && ativa.ondeJanela ? ativa : null; const vid = v && v.v; if (vid) vid.remove(); desenhaJanela(t); if (vid) { $('.jt-video', modal).append(vid); $('.jt-video', modal).classList.add('vivo'); } };
    $('[data-assistir-pc]', modal).onclick = () => {
      const v = ativa && ativa.ondeJanela ? ativa : null;
      deJanela = v && v.agora() > 5 ? { nome: t.nome, id: v.p.itens[v.p.i].id, pos: Math.floor(v.agora()) } : null;
      paraVideoPc();
      E().toca(t);
    };
    atualizaSom();
  }

  // ---------------------------------------------------------------- as telas do app
  const carregaScript = src => new Promise((ok, erro) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = erro; document.body.appendChild(sc); });
  // Os perfis vêm do banco: espera um pouco mais por eles (na segunda visita já estão guardados aqui).
  Promise.race([primeira, new Promise(ok => setTimeout(ok, perfisDoApp().length ? 0 : 10000))]).then(quemAssiste).then(usaPerfil).then(() => carregaScript('dados.js?v=1798429198')).then(() => {
    /* global Dados */
    Dados.abre = () => listaPronta.then(l => Dados.monta(l.c));
    return carregaScript('app.js?v=1798429198');
  }).catch(e => { console.error(e); aviso('Não deu para abrir o Europlay. Recarregue a página.', 1e9); });
}
})();
