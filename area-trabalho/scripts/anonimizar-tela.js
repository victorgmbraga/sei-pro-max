// SEI Pro Max: captura anonimizada da tela aberta do SEI, para as fixtures de teste
// (`sei-nucleo/tests/fixtures`; ver o LEIAME de lá).
//
// Cole no Console (F12) com a tela aberta. Nada sai do navegador: o script lê de novo esta mesma tela
// (um GET do endereço aberto, como um F5; sem o que as extensões acrescentam), troca os dados por
// fictícios e salva <acao>.html em Downloads. Não clica em nada e não envia formulário.
//
// Troca: hashes de sessão (64 hexadecimais), números de processo (o mesmo número vira sempre o mesmo
// fictício), e-mails, o endereço do SEI, o login (prefixo do cookie), nomes, unidade, grupos,
// observações, dicas e campos preenchidos. Mantém rótulos do SEI (cabeçalhos, botões, menu), datas e
// ids internos. No fim confere se algum texto original sobrou e lista no console o que ficou como
// estava, para a pessoa conferir ANTES de enviar o arquivo. Provas: tests/e2e/anonimizar-tela.spec.ts.
(async () => {
  const HOST = 'sei.exemplo.gov.br';
  const ZEROS = '0'.repeat(64);
  const acao = new URLSearchParams(location.search).get('acao') || 'tela';

  const resp = await fetch(location.href, { credentials: 'same-origin', cache: 'no-store' });
  if (!resp.ok || !resp.url.includes('acao=' + acao)) {
    console.error('Não consegui reler a tela (a sessão pode ter expirado). Nada foi salvo.');
    return;
  }
  const charset = /charset=([\w-]+)/i.exec(resp.headers.get('content-type') || '')?.[1] || 'iso-8859-1';
  const bruto = new TextDecoder(charset).decode(await resp.arrayBuffer());

  // 1. Trocas no texto inteiro: hashes de sessão, números de processo, e-mails e o endereço.
  const protocolos = new Map();
  const ficticios = new Set();
  // E-mails: um fictício por endereço (em alguns SEIs o login é o e-mail; assim os usuários continuam distintos).
  const emails = new Map();
  const emailFalso = (m) => {
    if (ficticios.has(m.toLowerCase())) return m;
    const chave = m.toLowerCase();
    if (!emails.has(chave)) {
      emails.set(chave, `usuario${String(emails.size + 1).padStart(2, '0')}@exemplo.gov.br`);
      ficticios.add(emails.get(chave));
    }
    return emails.get(chave);
  };
  const protocoloFalso = (m) => {
    if (ficticios.has(m)) return m;
    if (!protocolos.has(m)) {
      const seq = String(protocolos.size + 1);
      const partes = m.match(/\d+/g);
      let maior = 0;
      partes.forEach((p, i) => { if (p.length > partes[maior].length) maior = i; });
      let i = 0;
      protocolos.set(m, m.replace(/\d+/g, (p) => (i++ === maior ? ('0'.repeat(p.length) + seq).slice(-p.length) : '0'.repeat(p.length))));
      ficticios.add(protocolos.get(m));
    }
    return protocolos.get(m);
  };
  const ehIp = /^[\d.]+$/.test(location.hostname);
  const dominio = location.hostname.split('.').slice(1).join('.');
  const trocarDominio = !ehIp && dominio.split('.').length >= 3;
  const limparTexto = (s) => {
    s = s
      .replace(/[0-9a-f]{64}/gi, ZEROS)
      .replace(/(infra_hash=)[0-9a-z]+/gi, `$1${ZEROS}`)
      .replace(/(?<![\w.\/-])\d+(?:[.\/-]\d+){2,}(?![\w\/-]|\.\d)/g, (m) => (m.match(/\d/g).length >= 10 ? protocoloFalso(m) : m))
      .replace(/(?<!\d)\d{15,25}(?!\d)/g, protocoloFalso)
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/gi, emailFalso)
      .split(location.hostname).join(HOST);
    return trocarDominio ? s.split(dominio).join('exemplo.gov.br') : s;
  };

  const doc = new DOMParser().parseFromString(limparTexto(bruto), 'text/html');

  // 2. Trocas na página: cada texto original vira um fictício, sempre o mesmo para o mesmo original.
  const trocas = new Map();
  const contagem = {};
  const valoresFalsos = new Set(['usuario_teste', 'usuario.teste']);
  const falso = (original, rotulo) => {
    const chave = original.trim();
    if (valoresFalsos.has(chave)) return chave;
    if (!trocas.has(chave)) {
      contagem[rotulo] = (contagem[rotulo] || 0) + 1;
      trocas.set(chave, `${rotulo} ${String(contagem[rotulo]).padStart(2, '0')}`);
      valoresFalsos.add(trocas.get(chave));
    }
    return trocas.get(chave);
  };
  const registrarPartes = (original) => {
    const fict = trocas.get(original.trim());
    for (const p of original.split(/\s[-–|]\s|[\/(),;]/)) {
      const t = p.trim();
      if (t.length >= 4 && /\p{L}/u.test(t) && !trocas.has(t)) trocas.set(t, fict);
    }
  };
  const SEGURO = /^[\s\d\p{P}\p{S}]*$/u;
  const PESSOAL = '[id*="usuario" i], [class*="usuario" i], [id*="unidade" i], [class*="unidade" i], [id*="orgao" i], [class*="orgao" i]';
  const ZONA_SEGURA = 'th, caption, legend, label, .infraButton, [id*="BarraLocalizacao" i], [id*="Paginacao" i], [id*="BarraComandos" i], [id*="menu" i] a[href*="acao="]';
  const mantidos = new Set();
  const rotuloDaColuna = (td) => {
    const cab = [...(td.closest('table')?.rows || [])].find((tr) => tr.querySelector('th'));
    const t = cab?.cells[td.cellIndex]?.textContent.trim().replace(/\s+/g, ' ');
    return t && t.length <= 25 && !SEGURO.test(t) ? t : 'Texto';
  };

  // Login do usuário (vem no prefixo do cookie, numa entrada oculta).
  for (const inp of doc.querySelectorAll('input[value]')) {
    const v = inp.getAttribute('value');
    if (/prefixocookie/i.test(inp.id + inp.name) && /_SEI_/i.test(v)) {
      const login = v.replace(/^.*?_SEI_/i, '');
      trocas.set(login, 'usuario_teste');
      trocas.set(login.replace(/_/g, '.'), 'usuario.teste');
      inp.setAttribute('value', 'ORGAO_SEI_usuario_teste');
    }
  }

  // Textos visíveis.
  const andar = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textos = [];
  for (let n; (n = andar.nextNode());) textos.push(n);
  for (const n of textos) {
    const t = n.nodeValue;
    const el = n.parentElement;
    if (SEGURO.test(t) || el.closest('script, style, option')) continue;
    const pessoal = el.closest(PESSOAL);
    const td = el.closest('td');
    if (!pessoal && !td && el.closest(ZONA_SEGURA)) { mantidos.add(t.trim()); continue; }
    n.nodeValue = t.replace(t.trim(), falso(t, td ? rotuloDaColuna(td) : 'Texto'));
    if (pessoal) registrarPartes(t);
  }

  // Listas de seleção (unidades, grupos, usuários).
  for (const sel of doc.querySelectorAll('select')) {
    const id = sel.id + ' ' + sel.name;
    const rotulo = /unidade/i.test(id) ? 'UNIDADE' : /grupo/i.test(id) ? 'Grupo' : /usuario/i.test(id) ? 'Usuario' : sel.closest('td') ? 'Opcao' : null;
    for (const op of sel.querySelectorAll('option')) {
      const t = op.textContent;
      if (SEGURO.test(t) || /^(tod[oa]s|nenhum[a]?|selecione.*)$/i.test(t.trim())) continue;
      if (rotulo) { op.textContent = falso(t, rotulo); registrarPartes(t); }
      else mantidos.add(`[lista ${sel.id || sel.name}] ${t.trim()}`);
    }
  }

  // Dicas e textos alternativos.
  const ATRIBUTOS = ['title', 'alt', 'aria-label', 'placeholder', 'data-original-title', 'data-bs-original-title', 'data-title', 'data-tooltip'];
  for (const el of doc.body.querySelectorAll('*')) {
    for (const nome of ATRIBUTOS) {
      const v = el.getAttribute(nome);
      if (v == null || SEGURO.test(v)) continue;
      const pessoal = el.closest(PESSOAL);
      const td = el.closest('td');
      const link = el.closest('a');
      const iconeDeAcao = el.tagName === 'IMG' && (!td || /acao=/.test(link?.getAttribute('href') || '') || link?.hasAttribute('onclick'));
      if (!pessoal && (iconeDeAcao || (!td && el.closest(ZONA_SEGURA)))) { mantidos.add(`[${nome}] ${v.trim()}`); continue; }
      el.setAttribute(nome, falso(v, td ? rotuloDaColuna(td) : 'Dica'));
      if (pessoal) registrarPartes(v);
    }
  }

  // Campos de texto preenchidos.
  for (const inp of doc.querySelectorAll('input[value], textarea')) {
    const tipo = (inp.getAttribute('type') || 'text').toLowerCase();
    if (inp.tagName === 'TEXTAREA' || !['text', 'search', 'email', 'tel'].includes(tipo)) continue;
    const v = inp.getAttribute('value');
    if (v && !SEGURO.test(v)) inp.setAttribute('value', falso(v, 'Campo'));
  }

  // 3. Os mesmos originais em qualquer lugar: scripts, atributos, comentários e textos mantidos.
  const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const aspas = (s) => s.replace(/'/g, "\\'").replace(/"/g, '\\"');
  const unicode = (s) => s.replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const variantes = (s) => [...new Set([s, aspas(s), unicode(s), unicode(aspas(s))])];
  const pares = [...trocas].filter(([o]) => o.length >= 4).sort((a, b) => b[0].length - a[0].length)
    .flatMap(([o, f]) => variantes(o).map((v) => [new RegExp(`(?<![\\p{L}\\p{N}_])${escapar(v)}(?![\\p{L}\\p{N}_])`, 'gu'), f]));
  const aplicar = (s) => pares.reduce((acc, [re, f]) => acc.replace(re, f), s);
  // Nas dicas (infraTooltipMostrar) todo texto sai; no resto do código ficam nomes, ids e links.
  const literalFalso = (v) => {
    const dica = /infraTooltipMostrar/.test(v);
    return v.replace(/(['"])((?:\\.|(?!\1).)*)\1/g, (l, q, s) =>
      SEGURO.test(s) || /controlador|acao=|\.php|^javascript:|^[#\/]/.test(s) || (!dica && /^[\w$.#-]*$/.test(s)) ? l : q + falso(s, 'Dica') + q);
  };
  const todos = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
  for (let n; (n = todos.nextNode());) n.nodeValue = aplicar(n.nodeValue);
  for (const el of doc.querySelectorAll('*')) {
    for (const a of [...el.attributes]) {
      let v = aplicar(a.value);
      if (/^on/i.test(a.name) || (a.name === 'href' && /^javascript:/i.test(v))) v = literalFalso(v);
      if (v !== a.value) el.setAttribute(a.name, v);
    }
  }

  // 4. Arquivo final, em UTF-8, com a URL de origem anonimizada na primeira linha.
  for (const m of doc.querySelectorAll('meta[http-equiv="Content-Type" i]')) m.setAttribute('content', 'text/html; charset=utf-8');
  for (const m of doc.querySelectorAll('meta[charset]')) m.setAttribute('charset', 'utf-8');
  const doctype = /^\s*(<!DOCTYPE[^>]*>)/i.exec(bruto)?.[1] || '<!DOCTYPE html>';
  const final = limparTexto(`<!-- url: ${location.href} -->\n${doctype}\n${aplicar(doc.documentElement.outerHTML)}\n`);

  const sobras = [...trocas.keys(), ...protocolos.keys(), ...emails.keys(), ...(ehIp ? [] : [location.hostname])]
    .filter((o) => o.length >= 4 && final.includes(o));
  const nome = `${acao}.html`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([final], { type: 'text/html;charset=utf-8' }));
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();

  const linhas = doc.querySelectorAll('table tr:has(td)').length;
  console.log(`Arquivo ${nome} salvo em Downloads.\nTela: ${acao} · ${linhas} linhas de tabela · ${protocolos.size} números de processo, ${emails.size} e-mails e ${trocas.size} textos trocados por fictícios.`);
  if (sobras.length) console.warn('ATENÇÃO, não envie ainda: estes textos originais continuam no arquivo:\n' + sobras.join('\n'));
  console.log('Textos mantidos como estavam (rótulos do SEI). Confira se nenhum é dado seu ou de processo:\n' + [...mantidos].join('\n'));
  return { nome, linhas, protocolos: protocolos.size, emails: emails.size, trocas: trocas.size, sobras };
})();
