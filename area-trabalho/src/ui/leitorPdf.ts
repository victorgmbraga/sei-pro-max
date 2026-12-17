/**
 * O PDF no leitor do Chromium, com ou sem a barra de ferramentas dele. As opções vão depois do `#`, que o navegador não
 * envia ao servidor: o link assinado do SEI segue igual. `view=FitH`: página na largura do painel. Outro navegador (ou
 * leitor de PDF de outra extensão) que não conheça as opções só as ignora.
 */
export const enderecoDoPdf = (url: string, ferramentas: boolean): string => `${url.split('#')[0]}#toolbar=${ferramentas ? 1 : 0}&navpanes=0&view=FitH`;
