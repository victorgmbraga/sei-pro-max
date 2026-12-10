// SEI Pro Max: captura anonimizada da tela aberta do SEI, para as fixtures de teste
// (`sei-nucleo/tests/fixtures`; ver o LEIAME de lá).
//
// Cole no Console (F12) com a tela aberta. Nada sai do navegador: o script lê de novo esta mesma tela
// (um GET do endereço aberto, como um F5; sem o que as extensões acrescentam), troca os dados por
// fictícios e salva <acao>.html em Downloads. Não clica em nada e não grava nada no SEI.
//
// Listas com páginas: com PAGINAS = [0, 1, 'ultima'], lê também a 2ª e a última página, mandando o
// formulário da própria tela só com o número da página trocado (o mesmo POST do clique em "próxima
// página"; só leitura), e salva <acao>_p1.html e <acao>_pN.html. Um mesmo dado vira o mesmo fictício
// em todos os arquivos. Confere se cada resposta é mesmo a página pedida; se não for, não salva nada.
// O SEI lembra a última página vista: a tela relida pode ser outra (o arquivo leva o número dela), e no
// fim um último POST devolve o SEI a essa página.
//
// Várias telas de uma vez: com TELAS = ['bloco_interno_listar', 'retorno_programado_listar', ...] (as ações dos
// itens do menu; no SEI 5 cada item traz a sua no atributo `link`), lê cada tela pelo link que o menu da tela
// aberta traz, uma por vez (com PAGINAS, também as páginas de cada uma), e salva um arquivo por tela, todas com os
// mesmos fictícios. Nas listas de blocos (`bloco_*_listar`), abre também um bloco: entre os cinco primeiros, o
// primeiro com dois itens ou mais (rel_bloco_protocolo_listar_<lista>.html). Tela que não está no menu ou não vem
// como esperado fica de fora, com aviso no console; as outras são salvas. O navegador pode pedir para permitir
// vários downloads.
//
// Tela aberta DENTRO do processo (interface original: Incluir Documento depois de escolher o tipo, Concluir
// Processo, Enviar Processo, Gerar PDF...): com QUADRO = true, o script lê o que está no quadro da direita do
// jeito que o navegador mostra, SEM nenhuma requisição ao SEI (nem um F5: algumas dessas telas só aparecem depois
// de um clique, e pedir de novo poderia repetir o que o clique fez). Salva um arquivo por quadro com formulário ou
// tabela (a árvore fica de fora), com a ação do endereço do quadro no nome. Não clique em Salvar/Enviar/Concluir:
// a tela só precisa estar aberta. Janela separada (lupa): rode o script nela, sem QUADRO.
// Com QUADRO e a tela Enviar Processo aberta, TERMO_UNIDADE = 'SEG' (o começo de uma sigla) pede ao SEI a lista
// de unidades que o campo "Unidades" sugere ao digitar (o mesmo pedido do campo; só leitura) e salva
// unidade_auto_completar_envio_processo.xml, com siglas e nomes trocados.
//
// Troca: hashes de sessão (64 hexadecimais), números de processo (o mesmo número vira sempre o mesmo
// fictício), e-mails, o endereço do SEI, o login (prefixo do cookie), nomes, unidade, grupos,
// observações, dicas e campos preenchidos. Mantém rótulos do SEI (cabeçalhos, botões, menu), valores que
// o SEI escreve nas células (estado do bloco: Gerado, Disponibilizado...; Sim/Não), datas e ids internos. No fim confere se algum texto original sobrou e lista no console o que ficou como
// estava, para a pessoa conferir ANTES de enviar o arquivo. Provas: tests/e2e/anonimizar-tela.spec.ts.
(async () => {
  // Páginas da lista: [0] = só a tela aberta. [0, 1, 'ultima'] = também a 2ª e a última (ver acima).
  const PAGINAS = [0];
  // Várias telas de uma vez: as ações dos itens do menu do SEI (o `link="..."` de cada item), lidas pelo link que o
  // próprio menu traz, uma por vez. Vazio = só a tela aberta. Nas listas de blocos, abre também um bloco (o primeiro,
  // entre os cinco primeiros, com pelo menos dois itens): o mesmo GET do clique no número.
  const TELAS = [];
  // Tela aberta dentro do processo, lida do quadro sem requisição (ver acima). Com ela, TELAS e PAGINAS não valem.
  const QUADRO = false;
  // Com QUADRO e a tela Enviar Processo aberta: o começo de uma sigla de unidade, para salvar as sugestões do campo.
  const TERMO_UNIDADE = '';
  const HOST = 'sei.exemplo.gov.br';
  const ZEROS = '0'.repeat(64);
  const acaoAberta = new URLSearchParams(location.search).get('acao') || 'tela';
  const lote = !QUADRO && TELAS.length > 0;
  const avisos = [];

  const decodificar = async (resp) => {
    const charset = /charset=([\w-]+)/i.exec(resp.headers.get('content-type') || '')?.[1] || 'iso-8859-1';
    return new TextDecoder(charset).decode(await resp.arrayBuffer());
  };
  const analisar = (html) => new DOMParser().parseFromString(html, 'text/html');
  const atualDe = (html) => analisar(html).querySelector('[name="hdnInfraPaginaAtual"]')?.getAttribute('value');
  const modoPaginas = !QUADRO && PAGINAS.some((p) => p !== 0);
  // Corpo de formulário em ISO-8859-1, como o SEI espera (como no sei-nucleo, formulario.ts).
  const latin1 = (v) => [...v].map((c) => (c === ' ' ? '+' : /[A-Za-z0-9\-_.*]/.test(c) ? c : c.charCodeAt(0) > 0xff ? '' : '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))).join('');
  const corpoDe = (campos) => campos.map(([n, v]) => `${latin1(n)}=${latin1(v)}`).join('&');

  // Uma tela: o GET do endereço (como um F5 ou o clique no menu) e, no modo de páginas, as demais pelo formulário da
  // própria tela, só com a página trocada; corpo em ISO-8859-1, como o SEI espera (como no sei-nucleo, formulario.ts).
  // O SEI lembra a última página vista: a relida pode não ser a 1ª, e no fim o SEI volta a ela.
  // Devolve as capturas ou, se algo não veio como esperado, `{ erro }` (e nada desta tela é salvo).
  const lerTela = async (url, acao, nome = acao) => {
    const resp = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    if (!resp.ok || new URL(resp.url).origin !== location.origin || !resp.url.includes('acao=' + acao)) {
      return { erro: `Não consegui ler a tela ${acao} (a sessão pode ter expirado).` };
    }
    const bruto = await decodificar(resp);
    const doc0 = analisar(bruto);
    const form = [...doc0.querySelectorAll('form')].find((f) => f.querySelector('[name="hdnInfraPaginaAtual"]'));
    const action = form && new URL(form.getAttribute('action') || '', resp.url);
    const paginada = !!form && action.origin === location.origin;
    const inicial = paginada ? Number(atualDe(bruto)) || 0 : 0;
    const capturas = [{ acao, nome, pagina: inicial, inicial, url, bruto }];
    if (modoPaginas && !paginada) console.log(`${acao}: esta tela não tem lista com páginas; só ela é salva.`);
    if (!modoPaginas || !paginada) return { capturas };
    const ultima = Math.max(inicial, ...[...bruto.matchAll(/infraAcaoPaginar\(\s*['"]=['"]\s*,\s*(\d+)/g)].map((m) => Number(m[1])));
    const pedidas = [...new Set(PAGINAS.map((p) => (p === 'ultima' ? ultima : p)))].filter((p) => p >= 0 && p <= ultima && p !== inicial);
    const campos = [];
    for (const el of form.querySelectorAll('input, select, textarea')) {
      const n = el.getAttribute('name');
      if (!n || el.hasAttribute('disabled')) continue;
      const tipo = (el.getAttribute('type') || 'text').toLowerCase();
      if (el.tagName === 'INPUT') {
        if (['submit', 'button', 'image', 'reset', 'file'].includes(tipo)) continue;
        if ((tipo === 'checkbox' || tipo === 'radio') && !el.hasAttribute('checked')) continue;
        campos.push([n, el.getAttribute('value') ?? (tipo === 'checkbox' || tipo === 'radio' ? 'on' : '')]);
      } else if (el.tagName === 'TEXTAREA') campos.push([n, el.textContent]);
      else {
        const ops = [...el.querySelectorAll('option')];
        const marcadas = ops.filter((o) => o.hasAttribute('selected'));
        const escolhidas = marcadas.length ? marcadas : !el.hasAttribute('multiple') && ops.length ? [ops[0]] : [];
        for (const o of escolhidas) campos.push([n, o.getAttribute('value') ?? o.textContent.trim()]);
      }
    }
    const postar = async (p) => {
      const corpo = corpoDe(campos.map(([n, v]) => [n, n === 'hdnInfraPaginaAtual' ? String(p) : n === 'hdnInfraItemId' || n === 'hdnInfraItensSelecionados' ? '' : v]));
      const r = await fetch(action.href, { method: 'POST', credentials: 'same-origin', cache: 'no-store', body: corpo, headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=ISO-8859-1' } });
      return r.ok ? decodificar(r) : '';
    };
    let erro = '';
    for (const p of pedidas) {
      const b = await postar(p);
      const atual = atualDe(b);
      if (atual !== String(p)) {
        erro = `${acao}: a página ${p + 1} não veio (o SEI devolveu ${atual == null ? 'outra tela' : 'a página ' + (Number(atual) + 1)}).`;
        break;
      }
      capturas.push({ acao, nome, pagina: p, inicial, url: action.href, bruto: b, post: true });
    }
    if (pedidas.length) await postar(inicial).catch(() => '');
    return erro ? { erro } : { capturas };
  };

  // Um bloco da lista: os links do número que a própria lista traz; o primeiro com pelo menos dois itens.
  const LISTAS_DE_BLOCOS = /^bloco_\w+_listar$/;
  const linhasDe = (html) => Math.max(0, ...[...analisar(html).querySelectorAll('table')].map((t) => t.querySelectorAll('tr:has(td)').length));
  const lerUmBloco = async (lista) => {
    const doc = analisar(lista.bruto);
    const links = [...new Set([...doc.querySelectorAll('table a[href*="acao=rel_bloco_protocolo_listar"]')].map((a) => new URL(a.getAttribute('href'), lista.url).href))]
      .filter((u) => new URL(u).origin === location.origin)
      .slice(0, 5);
    let melhor = null;
    for (const u of links) {
      const r = await lerTela(u, 'rel_bloco_protocolo_listar', `rel_bloco_protocolo_listar_${lista.acao}`);
      if (r.erro) continue;
      const n = linhasDe(r.capturas[0].bruto);
      if (!melhor || n > melhor.n) melhor = { n, capturas: r.capturas.slice(0, 1) };
      if (n >= 2) break;
    }
    if (!melhor) avisos.push(`${lista.acao}: nenhum bloco aberto (a lista não tem blocos ou o link não respondeu).`);
    else if (melhor.n < 2) avisos.push(`${lista.acao}: nenhum dos ${links.length} primeiros blocos tem dois itens; foi o de ${melhor.n}.`);
    return melhor ? melhor.capturas : [];
  };

  // Quadros com tela dentro desta página (de qualquer profundidade, só da mesma origem): o DOM como está, sem pedir
  // nada ao SEI. Fica de fora a árvore e a moldura que só leva outro quadro.
  const lerQuadros = () => {
    const achados = [];
    const visitar = (win, caminho) => {
      for (let i = 0; i < win.frames.length; i++) {
        const f = win.frames[i];
        let doc;
        try {
          doc = f.document;
          if (!doc?.body || f.location.origin !== location.origin) continue;
        } catch {
          continue; // outra origem
        }
        const el = [...win.document.querySelectorAll('iframe, frame')].find((x) => x.contentWindow === f);
        const nome = el?.id || el?.name || `quadro${i}`;
        const acao = new URL(f.location.href).searchParams.get('acao') || '';
        const arvore = !!doc.querySelector('#divArvore') || /^(arvore_visualizar|procedimento_visualizar)$/.test(acao);
        const moldura = !!doc.querySelector('iframe, frame') && !doc.querySelector('form');
        if (!arvore && !moldura && doc.querySelector('form, table')) {
          const doctype = doc.doctype ? `<!DOCTYPE ${doc.doctype.name}${doc.doctype.publicId ? ` PUBLIC "${doc.doctype.publicId}"` : ''}${doc.doctype.systemId ? ` "${doc.doctype.systemId}"` : ''}>` : '<!DOCTYPE html>';
          achados.push({ acao: acao || 'quadro', nome: acao || nome, pagina: 0, inicial: 0, url: f.location.href, bruto: `${doctype}\n${doc.documentElement.outerHTML}`, quadro: [...caminho, nome].join(' > ') });
        }
        visitar(f, [...caminho, nome]);
      }
    };
    visitar(window, []);
    // Dois quadros com a mesma ação: o nome do quadro desempata.
    const usados = new Set();
    for (const q of achados) {
      if (usados.has(q.nome)) q.nome = `${q.nome}_${q.quadro.split(' > ').pop()}`;
      usados.add(q.nome);
    }
    return achados;
  };

  // Sugestões de unidade do campo "Unidades" do Enviar Processo: o endereço que a tela traz e os campos que o
  // sei-nucleo manda (tramitacao.ts, `resolverUnidade`), num POST, como o campo faz ao digitar. Só leitura.
  const AJAX_UNIDADE = /controlador_ajax\.php\?acao_ajax=unidade_auto_completar_envio_processo[^'"\s]*/;
  const extras = [];
  const lerSugestoesDeUnidade = async (telas) => {
    const tela = telas.find((t) => AJAX_UNIDADE.test(t.bruto));
    if (!tela) {
      avisos.push('TERMO_UNIDADE: nenhuma tela aberta traz o campo "Unidades" do Enviar Processo; as sugestões não foram lidas.');
      return;
    }
    const url = new URL(AJAX_UNIDADE.exec(tela.bruto)[0].replace(/&amp;/g, '&'), tela.url);
    if (url.origin !== location.origin) {
      avisos.push('TERMO_UNIDADE: o endereço das sugestões é de outro servidor; não foi lido.');
      return;
    }
    const campos = [['palavras_pesquisa', TERMO_UNIDADE], ['id_orgao', ''], ['unidade_atual', '0']];
    const r = await fetch(url.href, { method: 'POST', credentials: 'same-origin', cache: 'no-store', body: corpoDe(campos), headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=ISO-8859-1' } });
    if (!r.ok || new URL(r.url).origin !== location.origin) {
      avisos.push('TERMO_UNIDADE: o SEI não respondeu às sugestões (a sessão pode ter expirado).');
      return;
    }
    extras.push({ nome: 'unidade_auto_completar_envio_processo.xml', url: url.href, bruto: await decodificar(r) });
  };

  const capturas = [];
  if (QUADRO) {
    capturas.push(...lerQuadros());
    if (TERMO_UNIDADE.trim()) await lerSugestoesDeUnidade(capturas);
    if (!capturas.length) {
      console.error('Nenhuma tela aberta dentro do processo (quadro com formulário ou tabela). Abra a tela no SEI e rode de novo. Nada foi salvo.');
      return;
    }
  } else if (!lote) {
    const r = await lerTela(location.href, acaoAberta);
    if (r.erro) {
      console.error(r.erro + ' Nada foi salvo.');
      return;
    }
    capturas.push(...r.capturas);
  } else {
    // Só links do menu desta tela (os que o SEI entregou), um por ação.
    const doMenu = (a) => {
      const el = [...document.querySelectorAll('#infraMenu a[href*="acao="]')].find((x) => x.getAttribute('link') === a || new URL(x.getAttribute('href'), location.href).searchParams.get('acao') === a);
      return el && new URL(el.getAttribute('href'), location.href).href;
    };
    for (const a of TELAS) {
      const url = doMenu(a);
      if (!url) {
        avisos.push(`${a}: não está no menu desta tela; não foi lida.`);
        continue;
      }
      const r = await lerTela(url, a);
      if (r.erro) {
        avisos.push(r.erro + ' Nada desta tela foi salvo.');
        continue;
      }
      capturas.push(...r.capturas);
      if (LISTAS_DE_BLOCOS.test(a)) capturas.push(...(await lerUmBloco(r.capturas[0])));
    }
    if (!capturas.length) {
      console.error('Nenhuma tela foi lida. Nada foi salvo.\n' + avisos.join('\n'));
      return;
    }
  }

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

  for (const c of capturas) c.doc = new DOMParser().parseFromString(limparTexto(c.bruto), 'text/html');

  // 2. Trocas em cada página: cada texto original vira um fictício, sempre o mesmo para o mesmo original.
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
  // Unidade no formato "SIGLA - Nome" (listas de unidade, sugestões do envio): cada parte vira fictício ("SIGLA NN",
  // "Unidade NN") e o separador fica, porque o sei-nucleo separa a sigla por ele.
  const SEPARADOR_UNIDADE = /(\s+[-–]\s+)/;
  const unidadeFalsa = (v) => v.split(SEPARADOR_UNIDADE).map((parte, i) => (i % 2 || SEGURO.test(parte) ? parte : falso(parte, i ? 'Unidade' : 'SIGLA'))).join('');
  // Valores que o próprio SEI escreve nas células (estado do bloco, sim/não, a dica do ícone de cada assinatura):
  // ficam, para a tela continuar útil.
  const VALOR_DO_SEI = /^(gerado|disponibilizado|recebido|retornado|conclu[ií]do|sim|n[aã]o|assinatura)$/i;
  // Calendário (retorno programado): meses ("Dezembro", "Dezembro de 2026", "Dezembro/2026") e dias da semana, inteiros,
  // abreviados ou só a inicial. Fora da barra do usuário e da unidade (onde "SEG" pode ser sigla).
  const CALENDARIO = new RegExp(
    '^(?:(?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\\s*(?:de|\\/)?\\s*\\d{4})?' +
      '|domingo|(?:segunda|ter[cç]a|quarta|quinta|sexta)(?:-feira)?|s[aá]bado|dom|seg|ter|qua|qui|sex|s[aá]b|\\p{L})\\.?$',
    'iu',
  );
  const doSei = (t, pessoal) => VALOR_DO_SEI.test(t) || (!pessoal && CALENDARIO.test(t));
  const PESSOAL = '[id*="usuario" i], [class*="usuario" i], [id*="unidade" i], [class*="unidade" i], [id*="orgao" i], [class*="orgao" i]';
  const ZONA_SEGURA = 'th, caption, legend, label, .infraButton, [id*="BarraLocalizacao" i], [id*="Paginacao" i], [id*="BarraComandos" i], [id*="menu" i] a[href*="acao="], a.infraAnchorMenu, a[id^="linkMenu"]';
  const mantidos = new Set();
  const rotuloDaColuna = (td) => {
    const cab = [...(td.closest('table')?.rows || [])].find((tr) => tr.querySelector('th'));
    const t = cab?.cells[td.cellIndex]?.textContent.trim().replace(/\s+/g, ' ');
    return t && t.length <= 25 && !SEGURO.test(t) ? t : 'Texto';
  };

  for (const { doc } of capturas) {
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
      if (doSei(t.trim(), pessoal)) { mantidos.add(t.trim()); continue; }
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
        if (rotulo === 'UNIDADE' && SEPARADOR_UNIDADE.test(t.trim())) op.textContent = unidadeFalsa(t);
        else if (rotulo) { op.textContent = falso(t, rotulo); registrarPartes(t); }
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
        if (doSei(v.trim(), pessoal)) { mantidos.add(`[${nome}] ${v.trim()}`); continue; }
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
  }

  // Sugestões de unidade: "SIGLA - Nome" em `descricao`/`complemento` dos <item> (ou o texto das <option>), parte a
  // parte (`unidadeFalsa`). O termo digitado vira o mesmo fictício da sigla, quando é uma.
  for (const x of extras) {
    x.bruto = x.bruto
      .replace(/<item\b[^>]*>/g, (tag) => tag.replace(/(\s(?:descricao|complemento)=")([^"]*)(")/g, (m, a, v, f) => a + unidadeFalsa(v) + f))
      .replace(/(<option\b[^>]*>)([^<]*)(<\/option>)/g, (m, a, v, f) => a + unidadeFalsa(v) + f);
    x.termo = trocas.get(TERMO_UNIDADE.trim()) ?? falso(TERMO_UNIDADE, 'Termo');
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
  for (const { doc } of capturas) {
    const todos = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
    for (let n; (n = todos.nextNode());) n.nodeValue = aplicar(n.nodeValue);
    for (const el of doc.querySelectorAll('*')) {
      for (const a of [...el.attributes]) {
        let v = aplicar(a.value);
        if (/^on/i.test(a.name) || (a.name === 'href' && /^javascript:/i.test(v))) v = literalFalso(v);
        if (v !== a.value) el.setAttribute(a.name, v);
      }
    }
  }

  // 4. Arquivos finais, em UTF-8, com a URL de origem anonimizada na primeira linha (e, nas páginas
  // lidas por POST, o campo trocado na segunda).
  const arquivos = capturas.map(({ nome: base, pagina, inicial, url, bruto: b, doc, post, quadro }) => {
    for (const m of doc.querySelectorAll('meta[http-equiv="Content-Type" i]')) m.setAttribute('content', 'text/html; charset=utf-8');
    for (const m of doc.querySelectorAll('meta[charset]')) m.setAttribute('charset', 'utf-8');
    const doctype = /^\s*(<!DOCTYPE[^>]*>)/i.exec(b)?.[1] || '<!DOCTYPE html>';
    const nota = post
      ? `<!-- post: hdnInfraPaginaAtual=${pagina} (os demais campos: os do formulário da página relida, a ${inicial}) -->\n`
      : quadro
        ? `<!-- quadro: ${quadro}; o DOM da tela aberta, sem nova requisição (os scripts da tela já rodaram) -->\n`
        : '';
    const final = limparTexto(`<!-- url: ${url} -->\n${nota}${doctype}\n${aplicar(doc.documentElement.outerHTML)}\n`);
    return { nome: pagina ? `${base}_p${pagina}.html` : `${base}.html`, linhas: doc.querySelectorAll('table tr:has(td)').length, final };
  });
  for (const x of extras) {
    // O comentário vai depois da declaração <?xml?>, que precisa ser a primeira coisa do arquivo.
    const nota = `<!-- url: ${x.url} -->\n<!-- post: palavras_pesquisa=${x.termo}&id_orgao=&unidade_atual=0 -->\n`;
    const declaracao = /^\s*<\?xml[^>]*\?>\s*/.exec(x.bruto)?.[0] ?? '';
    const final = limparTexto(declaracao.trimEnd() + (declaracao ? '\n' : '') + nota + aplicar(x.bruto.slice(declaracao.length)) + '\n');
    arquivos.push({ nome: x.nome, linhas: (final.match(/<item\b|<option\b/g) || []).length, final });
  }

  // Sobra: original ainda no arquivo, sem estar colado em outra letra ("ação" dentro de "Observação" não é sobra;
  // "joana" em "joana_lima" é). Original igual a um fictício (tela já anonimizada) não conta.
  const tudo = arquivos.map((a) => a.final).join('\n');
  const sobras = [...trocas.keys(), ...protocolos.keys(), ...emails.keys(), ...(ehIp || location.hostname === HOST ? [] : [location.hostname])]
    .filter((o) => o.length >= 4 && !valoresFalsos.has(o) && !ficticios.has(o) && new RegExp(`(?<!\\p{L})${escapar(o)}(?!\\p{L})`, 'u').test(tudo));
  // Vários arquivos: um de cada vez (o navegador pode pedir para permitir vários downloads).
  for (const [i, { nome, final }] of arquivos.entries()) {
    if (i) await new Promise((r) => setTimeout(r, 300));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([final], { type: nome.endsWith('.xml') ? 'text/xml;charset=utf-8' : 'text/html;charset=utf-8' }));
    a.download = nome;
    document.body.append(a);
    a.click();
    a.remove();
  }

  const lista = arquivos.map((a) => `${a.nome} (${a.linhas} ${a.nome.endsWith('.xml') ? 'sugestões' : 'linhas de tabela'})`).join(', ');
  const telas = [...new Set(capturas.map((c) => c.acao))].join(', ');
  console.log(`${arquivos.length > 1 ? 'Arquivos salvos' : 'Arquivo salvo'} em Downloads: ${lista}.\n${telas.includes(',') ? 'Telas' : 'Tela'}: ${telas} · ${protocolos.size} números de processo, ${emails.size} e-mails e ${trocas.size} textos trocados por fictícios.`);
  if (avisos.length) console.warn('Telas que ficaram de fora ou incompletas:\n' + avisos.join('\n'));
  if (sobras.length) console.warn('ATENÇÃO, não envie ainda: estes textos originais continuam no arquivo:\n' + sobras.join('\n'));
  console.log('Textos mantidos como estavam (rótulos do SEI). Confira se nenhum é dado seu ou de processo:\n' + [...mantidos].join('\n'));
  const [{ nome, linhas }] = arquivos;
  return { nome, linhas, arquivos: arquivos.map(({ nome: n, linhas: l }) => ({ nome: n, linhas: l })), protocolos: protocolos.size, emails: emails.size, trocas: trocas.size, sobras, avisos };
})();
