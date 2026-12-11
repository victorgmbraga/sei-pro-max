# Roteiro de teste no SEI 5 real

Para conferir no SEI 5 o que só foi testado com telas do SEI 4.1, com a demonstração ou com o SEI falso (lista completa em
[COMPATIBILITY](COMPATIBILITY.md)). A ordem vai do que não muda nada ao que tira o processo da unidade: pare no
primeiro bloco que der errado.

## Antes de começar

- Instale o pacote mais novo (release `sei-pro-max-…-build.<n>.zip`, ou a pasta `dist/`). O ID da extensão é fixo: as
  preferências continuam.
- Escolha um **processo de teste** da sua unidade: não sigiloso, sem prazo correndo e que possa receber marcador,
  anotação, documento e andamento. Se o órgão tiver SEI de homologação, prefira-o para os blocos C a E.
- **Não mande prints nem textos do SEI real.** Depois de cada bloco, abra **Configurações → Diagnóstico → Copiar
  diagnóstico** (o texto aparece antes de copiar: só contagens e códigos) e mande junto com "passo N: certo" ou
  "passo N: errado, a tela disse …" sem números de processo, nomes ou unidades.
- Para os passos que leem as ações, deixe o processo **aberto no painel** ao copiar o diagnóstico: a linha "Ações
  oferecidas pela árvore" conta só os processos abertos.
- Os passos também estão na extensão: **Configurações → Roteiro de teste no SEI 5**. Marque cada um (certo, errado,
  não fiz) e o "Copiar diagnóstico" leva as marcações (só o número do passo e a marcação). Os títulos e a ordem são os
  deste documento; um teste confere que os dois não se separam.

## Bloco A: só leitura

Abrir um processo registra a visualização no SEI, como na interface original. Nada mais é gravado no SEI.

**Atalho: autoteste.** Abra o processo de teste no painel e vá a **Configurações → Roteiro de teste no SEI 5 →
"Testar a leitura"**. Ele confere sozinho os passos 1, 2, 4 e 5 e a parte do 3 que não sai da página (estrela e
Histórico do painel), marca os passos 1, 2, 4 e 5 e põe o resultado no diagnóstico. Nada é gravado no SEI; a estrela
e a nota que o processo já tinha não são mexidas. Na primeira vez, "Novos desde a visita anterior" fica pendente: feche
e abra a página depois de alguns minutos e rode de novo. Faltam à mão: o processo aberto na interface original (fim do
passo 3), o trecho ao passar o mouse (o autoteste lê o trecho direto, sem o cartão), e os passos 6 e 7.

1. **Lista e novos.** Abra o Controle de Processos. Feche e abra a página de novo depois de alguns minutos.
   No diagnóstico, "Idade" deve dizer `registros N, visita anterior sim`. Se disser `desligada`, a tela do SEI 5 não
   deu o id da unidade, e o contador de novos fica desligado. Confira também "Usuário identificado: sim; unidade
   identificada: sim": sem usuário identificado, as notas locais e o histórico ficam desligados (passos 3 e 4).
2. **Processo aberto.** Abra o processo de teste e passe pelas abas Documentos, Tramitações e Detalhes. No diagnóstico,
   "Ações oferecidas pela árvore" deve trazer `incluirDocumento`, `pdf`, `anotacao`, `marcador`, `atribuir`,
   `acompanhamento`, `andamento`, `enviar` e `concluir` (as que o SEI oferece a você nesse processo).
3. **Favoritos e histórico.** Clique na estrela do processo: ele aparece na visão Favoritos. Tire a estrela. Abra a
   visão Histórico: o processo de teste (aberto no passo 2) está no alto, e continua lá depois de recarregar a página.
   Vá à interface original (botão "Interface original"), abra lá outro processo e volte ao SEI Pro Max: ele também
   está no Histórico.
4. **Nota local.** Escreva uma nota (tecla `n`), salve, recarregue a página e confira que ela voltou. Apague.
5. **Prévia do documento.** Em Configurações, ligue "Prévia do conteúdo ao passar o mouse". Pare o mouse sobre um
   documento HTML grande da árvore: deve aparecer um trecho. Desligue de novo. (Ler o trecho é o mesmo que abrir o
   documento no leitor: o SEI pode registrar o acesso.)
6. **Troca de unidade.** Troque de unidade (cartão "Unidade atual" → trocar) e volte. A lista deve ser a da outra
   unidade, e os novos contados à parte.
7. **Sessão expirada.** Em outra aba, saia do SEI. Volte a esta e abra um processo: deve aparecer "Sua sessão do SEI
   terminou…" com o botão "Voltar e entrar", sem erro solto. Clique num documento do processo que já estava aberto: no
   lugar dele, "Sessão do SEI encerrada" (e não a tela de login do SEI dentro do painel). Antes de entrar de novo,
   copie o diagnóstico: "Sessão expirada: sim".

## Bloco B: gera arquivo, não altera o processo

8. **PDF.** No processo de teste, aba Documentos → "Selecionar para PDF" (ou `p`). Marque dois ou três documentos,
   inclusive um externo, e clique em "Gerar PDF". Baixe e confira o arquivo. Se algum ficou de fora, a lista diz qual.
   No diagnóstico, "PDF do processo: pronto 1". Se der erro, o código aparece ali.

## Bloco C: escrita que se desfaz (no processo de teste)

Cada ação mostra a prévia calculada pelo SEI e só grava no clique em "Confirmar e gravar no SEI".

9. **Marcador.** Ações → Marcador: adicione um marcador com texto. A linha deve mostrar o marcador com a cor certa.
   Depois retire-o. No diagnóstico, "Listas dos formulários: marcadores pronto N (com cor N)": se `com cor 0`, o SEI 5
   usa outros nomes de ícone.
10. **Atribuir.** Atribua o processo a você e depois remova a atribuição.
11. **Acompanhamento especial.** Inclua o processo num grupo. Depois, com ele já acompanhado, abra a ação de novo e
    mude o grupo (era o caso que falhava antes). Por fim, clique em "Acompanhamento especial" na navegação: a lista
    aparece dentro do SEI Pro Max, com a coluna "Acompanhamento" (grupo e observação), e vai crescendo até o total
    que a tela do SEI informa (o número na navegação); no fim não fica aviso. Procure (Ctrl+K ou a busca) um processo
    que no SEI esteja na última página: ele deve estar na lista. Depois abra a tela de Acompanhamento Especial do SEI
    pelo menu: ela deve abrir na mesma página em que você a deixou antes (a 1ª, se não mexeu).
12. **Quadro.** Modo quadro (`3`), colunas por Marcador. Arraste o cartão do processo de teste para outra coluna: o
    diálogo "Marcador" abre preenchido, do processo certo. Feche com Esc: nada é gravado. Faça o mesmo pelo teclado
    (cartão em foco, Shift+F10 → "Mover para…").

## Bloco D: deixa registro no processo

13. **Incluir documento.** Ações → Incluir documento (ou `i`): um tipo simples (por exemplo, Despacho), público, sem
    modelo. Confira a prévia, confirme e veja o documento na aba Documentos. Depois, pela interface original, exclua o
    documento (sem assinatura, a unidade pode excluí-lo). Repita com nível **restrito** e uma hipótese legal. Se der
    erro, anote se a tela disse "Nada foi gravado no SEI" ou mandou conferir no SEI.
14. **Atualizar andamento.** Registre um andamento curto. Ele fica no histórico do processo.

## Bloco E: tira o processo da unidade (por último)

15. **Candidatas do envio.** Ações → Enviar processo, digite só o começo de uma sigla que existe em várias unidades e
    clique em Revisar. Devem aparecer botões com as unidades. Escolha uma e **não confirme** (Esc). No diagnóstico,
    "Candidatas do envio: 1 vez(es)".
16. **Enviar.** Só para uma unidade de teste, ou com "Manter aberto nesta unidade" marcado.
17. **Concluir e reabrir.** Conclua o processo de teste e depois reabra-o pelo SEI Pro Max (Ações → Reabrir processo).
