import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { talentos } = JSON.parse(readFileSync(new URL('../catalogo-talentos-central.json', import.meta.url), 'utf8'));

test('SIGLAS-v10: 104 talentos únicos com resumo e página oficial', () => {
    // Ordem do índice fornecido pelo Campos, uma linha por página a partir da 90.
    const indice = [
        [103, 104],
        [1, 2, 3, 4, 5, 6, 7],
        [8, 9, 10, 11, 12, 13, 14],
        [15, 16, 17, 18, 19, 102],
        [20, 21, 22, 23, 24, 25, 26, 27],
        [28, 29, 30, 31, 32, 33, 34, 35],
        [36, 37, 38, 39, 40, 41, 42, 43],
        [44, 45, 46, 47, 48, 49, 50],
        [51, 52, 53, 54, 55, 56],
        [57, 58, 59, 60, 61, 62, 63],
        [64, 65, 66, 67, 68, 69, 70],
        [71, 72, 73, 74, 75, 76, 77],
        [78, 79, 80, 81, 82, 83, 84],
        [85, 86, 87, 88, 89, 90, 91],
        [92, 93, 94, 95, 96, 97],
        [98, 99, 100, 101],
    ];
    assert.equal(talentos.length, 104);
    assert.equal(new Set(talentos.map(t => t.nome)).size, 104);
    assert.equal(new Set(indice.flat()).size, 104);
    indice.forEach((ids, i) => {
        for (const id of ids) {
            const talento = talentos.find(t => t.id === id);
            assert.equal(talento.pagina_livro, 90 + i, talento.nome);
            assert.ok(talento.resumo.trim() && talento.bonus.trim() && talento.onde_se_aplica.trim(), talento.nome);
        }
    });
});
