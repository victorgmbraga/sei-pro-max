import { describe, expect, it } from 'vitest';
import {
  COMANDOS,
  comandoDaTecla,
  mapaDeTeclas,
  normalizarAtalhos,
  normalizarTecla,
  teclasEfetivas,
  trocarTecla,
  validarTecla,
} from '../../src/dominio/atalhos';
import { normalizar, preferenciasPadrao } from '../../src/persistencia/preferencias';

describe('atalhos: registro', () => {
  it('padrões de hoje, sem colisão', () => {
    const t = teclasEfetivas({});
    expect(t).toMatchObject({
      buscar: '/', ajuda: '?', acoes: 'a', proximo: 'j', anterior: 'k', abrir: 'o', selecionar: 'x',
      modoTabela: '1', modoCompacta: '2', modoQuadro: '3', telaCheia: 'f', documentoAnterior: '[', documentoProximo: ']',
    });
    const padroes = COMANDOS.map((c) => c.padrao);
    expect(new Set(padroes).size).toBe(padroes.length);
    for (const c of COMANDOS) expect('tecla' in validarTecla({ key: c.padrao })).toBe(true);
    expect(new Set(COMANDOS.map((c) => c.id)).size).toBe(COMANDOS.length);
  });
  it('as teclas da lista (não agem na tela cheia) são as de antes', () => {
    expect(COMANDOS.filter((c) => c.daLista).map((c) => c.padrao).sort()).toEqual(['/', '1', '2', '3', 'j', 'k', 'o', 'x'].sort());
  });
});

describe('atalhos: validação', () => {
  it('aceita letra, dígito e sinal; letra sem caixa', () => {
    expect(validarTecla({ key: 'q' })).toEqual({ tecla: 'q' });
    expect(validarTecla({ key: 'Q' })).toEqual({ tecla: 'q' });
    expect(validarTecla({ key: 'ç' })).toEqual({ tecla: 'ç' });
    expect(validarTecla({ key: '7' })).toEqual({ tecla: '7' });
    expect(validarTecla({ key: '=' })).toEqual({ tecla: '=' });
    expect(validarTecla({ key: '?' })).toEqual({ tecla: '?' });
    expect(normalizarTecla('J')).toBe('j');
  });
  it('recusa reservadas, modificadores e teclas sem caractere', () => {
    for (const key of ['Escape', 'Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) expect(validarTecla({ key })).toEqual({ motivo: 'reservada' });
    expect(validarTecla({ key: 'k', ctrlKey: true })).toEqual({ motivo: 'modificador' });
    expect(validarTecla({ key: 'k', metaKey: true })).toEqual({ motivo: 'modificador' });
    expect(validarTecla({ key: 'M', altKey: true })).toEqual({ motivo: 'modificador' });
    for (const key of ['F1', 'Home', 'Shift', 'Dead', '', 'ab', '\u0007']) expect(validarTecla({ key })).toEqual({ motivo: 'invalida' });
  });
});

describe('atalhos: resolução', () => {
  it('tecla → comando com as escolhas; a tecla antiga deixa de agir', () => {
    const mapa = mapaDeTeclas({ proximo: 'u' });
    expect(comandoDaTecla(mapa, { key: 'u' })).toBe('proximo');
    expect(comandoDaTecla(mapa, { key: 'U' })).toBe('proximo');
    expect(comandoDaTecla(mapa, { key: 'j' })).toBeNull();
    expect(comandoDaTecla(mapa, { key: 'k' })).toBe('anterior');
    expect(comandoDaTecla(mapa, { key: '?' })).toBe('ajuda');
    expect(comandoDaTecla(mapa, { key: 'u', ctrlKey: true })).toBeNull();
    expect(comandoDaTecla(mapa, { key: 'Escape' })).toBeNull();
  });
  it('trocar: conflito não grava; padrão remove a escolha', () => {
    expect(trocarTecla({}, 'proximo', { key: 'k' })).toEqual({ motivo: 'conflito', outro: 'anterior' });
    expect(trocarTecla({}, 'proximo', { key: 'Enter' })).toEqual({ motivo: 'reservada' });
    expect(trocarTecla({}, 'proximo', { key: 'K', ctrlKey: true })).toEqual({ motivo: 'modificador' });
    expect(trocarTecla({}, 'proximo', { key: 'U' })).toEqual({ escolhas: { proximo: 'u' } });
    expect(trocarTecla({ proximo: 'u' }, 'proximo', { key: 'j' })).toEqual({ escolhas: {} });
    // A tecla liberada por outra escolha fica livre.
    expect(trocarTecla({ proximo: 'u' }, 'anterior', { key: 'j' })).toEqual({ escolhas: { proximo: 'u', anterior: 'j' } });
  });
});

describe('atalhos: normalização das preferências', () => {
  it('inválida, reservada, desconhecida ou igual ao padrão sai', () => {
    expect(normalizarAtalhos({ proximo: 'Enter', anterior: 'Control', abrir: 3, xyz: 'q', selecionar: 'x', buscar: 'B' })).toEqual({ buscar: 'b' });
    expect(normalizarAtalhos(null)).toEqual({});
    expect(normalizarAtalhos(['q'])).toEqual({});
  });
  it('tecla repetida volta ao padrão (até não sobrar repetição)', () => {
    // "proximo" pega a tecla de "anterior": volta ao padrão.
    expect(normalizarAtalhos({ proximo: 'k' })).toEqual({});
    // Dois comandos alterados para a mesma tecla: os dois voltam.
    expect(normalizarAtalhos({ proximo: 'u', anterior: 'u' })).toEqual({});
    // Troca circular válida continua.
    expect(normalizarAtalhos({ proximo: 'k', anterior: 'j' })).toEqual({ proximo: 'k', anterior: 'j' });
    // Cascata: "abrir" volta ao padrão "o" e colide com quem tinha pegado o "o".
    expect(normalizarAtalhos({ abrir: 'j', proximo: 'o', anterior: 'j' })).toEqual({});
    const r = normalizarAtalhos({ abrir: 'q', proximo: 'q', selecionar: 'z' });
    expect(r).toEqual({ selecionar: 'z' });
    const t = Object.values(teclasEfetivas(r));
    expect(new Set(t).size).toBe(t.length);
  });
  it('preferência antiga sem `atalhos` vale o padrão', () => {
    const p = normalizar({ tema: 'escuro' });
    expect(p.atalhos).toEqual({});
    expect(preferenciasPadrao().atalhos).toEqual({});
    expect(normalizar({ atalhos: { telaCheia: 'T' } }).atalhos).toEqual({ telaCheia: 't' });
  });
});
