/**
 * Acessibilidade automática (axe-core, WCAG 2.2 A/AA e boas práticas) em todas as telas do workspace, nos temas claro e
 * escuro, na demonstração (dados fictícios). Só olha o SEI Pro Max (`#sei-pro-max-host`), não a página em volta.
 * Não substitui o teste com leitor de tela real (ver DESIGN_SYSTEM, Pendências); pega o que dá para pegar sozinho:
 * nomes, papéis, estrutura, foco em regiões roláveis, contraste e tamanho de alvo.
 */
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, semAnimacao, test, workspace } from './apoio';

type Pagina = import('@playwright/test').Page;

/** Para o diagnóstico de uma falha: tela, regra e os primeiros elementos, com o resumo do axe. */
async function auditar(p: Pagina, tela: string, achados: string[], semRegras: string[] = []) {
  await semAnimacao(p); // no meio de uma entrada, a opacidade falsearia o contraste
  const r = await new AxeBuilder({ page: p })
    .include('#sei-pro-max-host')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .disableRules(semRegras)
    .analyze();
  for (const v of r.violations)
    achados.push(`${tela}: ${v.id} — ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' > ')} (${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 200)})`).join('; ')}`);
}

const chamar = (p: Pagina, f: string, ...a: unknown[]) =>
  p.evaluate(([f, a]) => (globalThis as unknown as { __seiProMax: { ws: Record<string, (...x: unknown[]) => unknown> } }).__seiProMax.ws[f as string]!(...(a as unknown[])), [f, a] as const);

for (const tema of ['claro', 'escuro'] as const) {
  test(`acessibilidade (axe): todas as telas, tema ${tema}`, async ({ ext }) => {
    test.setTimeout(180_000);
    const p = await ext.contexto.newPage();
    await p.goto(`chrome-extension://${ext.id}/html/area-trabalho-demo.html?rapido`);
    const ws = workspace(p);
    await expect(ws.getByRole('navigation').getByRole('button', { name: /Recebidos/ })).toContainText(/\d+/);
    await chamar(p, 'mudarPrefs', { tema });
    await expect(ws).toHaveAttribute('data-tema', tema);
    const achados: string[] = [];
    const a = (tela: string, semRegras?: string[]) => auditar(p, tela, achados, semRegras);

    await a('lista (tabela)');

    // Planilha .xlsx (fictícia, com células coloridas e duas abas) e documento .docx no leitor.
    const doFormato = (formato: string) => p.evaluate((formato) => {
      const { fonte } = (globalThis as unknown as { __seiProMax: { fonte: { base: { detalhes: Map<string, { nivel: string; documentos: Array<{ id: string; formato: string; cancelado: boolean }> }> } } } }).__seiProMax;
      for (const [processo, d] of fonte.base.detalhes) {
        const doc = d.nivel !== 'sigiloso' && d.documentos.find((x) => x.formato === formato && !x.cancelado);
        if (doc) return { processo, doc: doc.id };
      }
      throw new Error(`demonstração sem ${formato}`);
    }, formato);
    const planilha = await doFormato('planilha');
    await chamar(p, 'abrir', planilha.processo);
    await ws.locator(`.sm-doc[data-doc="${planilha.doc}"]`).click();
    await expect(ws.locator('.sm-planilha').getByRole('cell', { name: 'Papel A4 (resma)' })).toBeVisible();
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/planilha-${tema}.png` });
    await a('planilha no leitor');
    await chamar(p, 'fecharAba', planilha.processo);
    const texto0 = await doFormato('docx');
    await chamar(p, 'abrir', texto0.processo);
    await ws.locator(`.sm-doc[data-doc="${texto0.doc}"]`).click();
    await expect(ws.locator('.sm-texto').getByRole('cell', { name: 'Suporte técnico' })).toBeVisible();
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/docx-${tema}.png` });
    await a('documento .docx no leitor');
    await chamar(p, 'fecharAba', texto0.processo);
    // A demonstração não tem apresentação: o mesmo documento passa a entregar a fixture .pptx.
    await p.evaluate((bytes) => {
      const { fonte } = (globalThis as unknown as { __seiProMax: { fonte: { baixarAnexo: () => Promise<Uint8Array> } } }).__seiProMax;
      const original = fonte.baixarAnexo;
      fonte.baixarAnexo = () => {
        fonte.baixarAnexo = original;
        return Promise.resolve(new Uint8Array(bytes));
      };
    }, [...readFileSync(new URL('../fixtures/slides-ficticios.pptx', import.meta.url))]);
    await chamar(p, 'abrir', texto0.processo);
    await ws.locator(`.sm-doc[data-doc="${texto0.doc}"]`).click();
    await expect(ws.locator('.sm-slides').getByRole('heading', { name: 'Plano de contratação fictício' })).toBeVisible();
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/pptx-${tema}.png` });
    await a('apresentação .pptx no leitor');
    await chamar(p, 'fecharAba', texto0.processo);

    // Painel: abas, leitor, prévia do documento e modo PDF.
    // Um processo aberto na unidade (com todas as ações, inclusive incluir documento).
    const alvo = await p.evaluate(() => {
      const { fonte } = (globalThis as unknown as { __seiProMax: { fonte: { base: { processos: Array<{ id: string; protocolo: string; sigiloso: boolean }>; detalhes: Map<string, { acoes: Record<string, boolean> }> } } } }).__seiProMax;
      const x = fonte.base.processos.find((q) => !q.sigiloso && fonte.base.detalhes.get(q.id)?.acoes.incluirDocumento)!;
      return { id: x.id, protocolo: x.protocolo };
    });
    await ws.locator('#sm-busca').fill(alvo.protocolo);
    await ws.locator('.sm-linha', { hasText: alvo.protocolo }).click();
    const painel = ws.getByRole('complementary', { name: `Processo ${alvo.protocolo}` });
    const docs = painel.getByRole('list', { name: 'Documentos do processo' });
    await expect(docs).toBeVisible();
    await a('painel: documentos');
    const doc = docs.locator('.sm-doc:not(.cancelado)').first();
    await doc.hover();
    await expect(ws.getByRole('tooltip')).toBeVisible();
    await a('prévia do documento');
    await doc.click();
    await expect(painel.locator('.sm-leitor iframe')).toBeVisible();
    await a('leitor');
    await painel.getByRole('tab', { name: 'Tramitações' }).click();
    await expect(painel.getByRole('region', { name: 'Tramitações do processo' })).toBeVisible();
    await a('painel: tramitações');
    await painel.getByRole('tab', { name: 'Detalhes' }).click();
    await expect(painel.getByRole('region', { name: 'Dados do processo' }).getByRole('list', { name: 'Assuntos' })).toBeVisible();
    await a('painel: detalhes e nota local');
    await painel.getByRole('tab', { name: /Documentos/ }).click();
    await painel.getByRole('button', { name: 'Selecionar para PDF' }).click();
    await expect(painel.getByRole('button', { name: /Gerar PDF/ })).toBeVisible();
    await a('modo PDF');
    const reabrir = async () => {
      await p.keyboard.press('Escape');
      await chamar(p, 'abrir', alvo.id);
      await expect(painel).toBeVisible();
      await ws.locator('.sm-lista').focus();
    };
    await reabrir();

    // Tela cheia com um documento aberto.
    await painel.getByRole('button', { name: /Tela cheia do processo/ }).click();
    const cheia = ws.getByRole('complementary', { name: /em tela cheia$/ });
    await cheia.locator('.sm-doc:not(.cancelado)').first().click();
    await expect(cheia.locator('.sm-tc-leitor iframe')).toBeVisible();
    await a('tela cheia');
    await reabrir();

    // Ações: menu, formulário e prévia (nada é gravado: o diálogo fecha sem confirmar). Com o menu aberto, o axe conta
    // como "encobertos" os alvos que ficam embaixo dele; o tamanho deles é auditado nas outras telas.
    await painel.getByRole('button', { name: 'Ações' }).click();
    const menu = ws.getByRole('menu', { name: /Ações no processo/ });
    await expect(menu).toBeVisible();
    await a('menu de ações', ['target-size']);
    await menu.getByRole('menuitem', { name: 'Anotação…' }).click();
    const dialogo = ws.getByRole('dialog', { name: 'Anotação' });
    const texto = dialogo.getByRole('textbox', { name: 'Anotação da unidade' });
    await expect(texto).toBeFocused();
    await a('ação: formulário');
    await texto.fill('Texto fictício para a prévia.');
    await dialogo.getByRole('button', { name: 'Revisar' }).click();
    await expect(dialogo.getByRole('table', { name: /O que muda/ })).toBeVisible();
    await a('ação: prévia');
    await reabrir();
    await p.keyboard.press('i');
    await expect(ws.getByRole('dialog', { name: 'Incluir documento' }).getByRole('searchbox', { name: 'Filtrar tipos de documento' })).toBeFocused();
    await a('incluir documento');
    await reabrir();

    // Paleta, ajuda.
    await p.keyboard.press('Control+k');
    await expect(ws.locator('.sm-paleta')).toBeVisible();
    await a('paleta');
    await p.keyboard.press('Escape');
    await chamar(p, 'abrirAjuda', true);
    await expect(ws.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible();
    await a('ajuda de atalhos');
    await p.keyboard.press('Escape');

    // Modos da lista e o quadro (menu "Mover para…" de um cartão).
    await chamar(p, 'fecharPainel');
    await ws.locator('#sm-busca').fill('');
    await chamar(p, 'mudarPrefs', { modoLista: 'compacta' });
    await expect(ws.getByRole('listbox', { name: 'Processos' })).toBeVisible();
    await a('lista compacta');
    await chamar(p, 'mudarPrefs', { modoLista: 'quadro' });
    await expect(ws.locator('.sm-quadro')).toBeVisible();
    await a('quadro');
    await ws.getByRole('button', { name: /^Colunas:/ }).click();
    await expect(ws.getByRole('menuitemradio', { name: 'Marcador' })).toBeVisible();
    await a('quadro: escolher colunas');
    await ws.getByRole('menuitemradio', { name: 'Marcador' }).click();
    await ws.locator('.sm-cartao[draggable="true"]').first().focus();
    await p.keyboard.press('Shift+F10');
    await expect(ws.getByRole('menu', { name: /^Mover .* para$/ })).toBeVisible();
    await a('quadro: mover para');
    await p.keyboard.press('Escape');
    await chamar(p, 'mudarPrefs', { modoLista: 'tabela' });

    // Demais visões (inclusive as que levam à interface original e as Configurações com o diagnóstico).
    for (const [visao, titulo] of [
      ['painel', 'Visão geral'],
      ['prazos', 'Prazos'],
      ['monitorados', 'Acompanhamento especial'],
      ['favoritos', 'Favoritos'],
      ['historico', 'Histórico'],
      ['blocos', 'Blocos de assinatura'],
      ['blocosReuniao', 'Blocos de reunião'],
      ['blocosInternos', 'Blocos internos'],
      ['pesquisa', 'Pesquisa'],
      ['configuracoes', 'Configurações'],
    ] as const) {
      await chamar(p, 'definirVisao', visao);
      await expect(ws.getByRole('heading', { name: titulo, exact: true }).first()).toBeVisible();
      await a(`visão ${titulo}`);
      if (visao === 'monitorados') {
        await chamar(p, 'mudarPrefs', { modoLista: 'compacta' });
        await expect(ws.locator('.sm-item').first()).toBeVisible();
        await a(`visão ${titulo} em lista`);
        await chamar(p, 'mudarPrefs', { modoLista: 'tabela' });
      }
    }

    // Backup: conferência antes de restaurar (nota diferente e preferências, com as duas caixas).
    await chamar(p, 'salvarNota', alvo.id, 'Nota fictícia.');
    const copia = await p.evaluate(async () => {
      const { ws } = (globalThis as unknown as { __seiProMax: { ws: { backup: { exportar(): Promise<{ texto: string }> } } } }).__seiProMax;
      return (await ws.backup.exportar()).texto;
    });
    await ws.getByLabel('Arquivo do backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(copia.replace('Nota fictícia.', 'Outra nota.')) });
    await expect(ws.getByRole('alertdialog', { name: /^Backup de/ })).toBeVisible();
    await a('configurações: restaurar backup');
    await ws.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();

    // Configurações (última visão do laço): roteiro de teste aberto, com um passo marcado.
    const roteiro = ws.getByRole('region', { name: 'Roteiro de teste no SEI 5' });
    await roteiro.getByText('Mostrar os 17 passos').click();
    await roteiro.locator('fieldset[data-passo="1"]').getByRole('radio', { name: 'Certo' }).check();
    await a('roteiro de teste');

    // Blocos de assinatura com os documentos de um bloco abertos.
    await chamar(p, 'definirVisao', 'blocos');
    await ws.locator('.sm-blocos tbody tr').first().getByRole('button', { name: /^Documentos do bloco/ }).click();
    await expect(ws.getByRole('table', { name: /^Documentos do bloco/ })).toBeVisible();
    await a('blocos: documentos do bloco');
    await chamar(p, 'definirVisao', 'blocosReuniao');
    await ws.locator('.sm-blocos tbody tr').first().getByRole('button', { name: /^Processos do bloco/ }).click();
    await expect(ws.getByRole('table', { name: /^Processos do bloco/ })).toBeVisible();
    await a('blocos de reunião: processos do bloco');

    // Uma tela do SEI pelo link do menu: na demonstração, sem o link, sai o aviso de erro.
    await ws.locator('.sm-blocos > .topo').getByRole('button', { name: 'Abrir no SEI' }).click();
    await expect(ws.locator('.sm-aviso.erro')).toContainText('não oferece o link de Blocos de Reunião');
    await a('aviso de erro');

    expect(achados).toEqual([]);
  });
}
