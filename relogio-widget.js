/* Widget relógio vivo da Central do Mestre (relogio-widget-1).
   Pedido de Campos: como um widget no canto superior da Central, arte do
   relógio do apocalipse sem nome, ponteiros marcando a hora REAL do
   computador/celular (hora local do aparelho), atualizando a cada segundo
   com movimento suave. No modo LEVE atualiza 1x por segundo, sem giro
   contínuo, para não pesar em aparelho fraco. */
(function () {
  'use strict';
  function angulosData(data) {
    var s = data.getSeconds() + data.getMilliseconds() / 1000;
    var m = data.getMinutes() + s / 60;
    var h = (data.getHours() % 12) + m / 60;
    return { hora: h * 30, minuto: m * 6, segundo: s * 6 };
  }
  function textoHora(data) {
    function dois(n) { return (n < 10 ? '0' : '') + n; }
    return dois(data.getHours()) + ':' + dois(data.getMinutes()) + ':' + dois(data.getSeconds());
  }
  var api = { angulosData: angulosData, textoHora: textoHora };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  var ARTE = 'data:image/webp;base64,' +
    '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' +
    'FwwOjwfmZubHGglGHc93ExIOs2OKDQ9zEwIW25kUm7jYvfDWT5BmA/yklTuHnrXdaooVrw3cYp61NDPzLCTcaCtpVngjSIvr6Ibr' +
    'UjBo7qNbuK8ZGAP2Pd3wfRoRsNFfColG9ddGICTsYDNUS+wAUsJJlMNJFk8i3Qb4pMUDlMMDIFnb96ipBo3ftzFYEanWy3m6VgTo' +
    'VJSD6gTYyaQZsiXMTgBnYUw3xHgWpNlNS6rd1Fwlzy0h6J39PNzmOPdk2M1Ilt2slM1utpJuNz1rDxpDNxgzuPZcTJVwgnNnWEs5' +
    'M2Mm9S4z//8ZfutGv30Lv30zvn1bwHMDvnMrv3NTv3N7v3sjfveW/O7N+d3b9Ls3DHhv3e/dhN+7Hb13Y37vFgXfzfq92/bTDfDT' +
    'rfDTTeHT7fHTjfLTLfPTzePTbdTTDRXUrfXTTfbT7dbTjQf0LfDzzfDzbcHzDRL0rfLzTfPz7ePzjfTzLfXzzeXzbfbzDffzrefL' +
    'TeCX28EvNwZfbhG/3Cx+uW34cgP55Vbiy03ll9vLLzcaX245v9x8fLkN/XJD8uXW9MtNypfb1S83Ll9uYb/czHy5rf1yg/PlVvfL' +
    'Tc+X29+vNwJfbwm/3hx8vU34esP49dbh603k19uJrzcWX28xv95sfL3t+HoD+vVW5OtNydfb0683Kl9vWb7evHy9jf16Q/P11ubr' +
    'Tc7X252vN74ftwA+bgZ83Bb4uEHwcavg46bBx+2DjxsJH7cUP24ufNxm+Ljh8HHr4eMmxMftSI8bEx+3KD5uVnzctvi4gfFxK+Pj' +
    'pqbH7Y2PGx0ftzw+bn583Ab1uCHycWvU4ybJx+2SjxunHrdQPm6metxW+bjB6nGr5eOmi8ftl48bsR63ZD1uznrcpvW4Yetx69bj' +
    'Jq7H7VyPGzset3g8bvZ63Pbx/g0A798K8P5Nwe7fHuz+jeLX/VsG3795AFZQOCC8VwAAUP0AnQEqQAFAAT5hJo9FJCIhITB3HECA' +
    'DAlsDYgeSr/gOEAYOhQH4AZ4A/qv4AW9kqL99QXyn+P/dj/AftV8sddfvn9t/vP+y/uX7m/Lns6668urzf9u/5n+H/LH5h/6f/w+' +
    'xT9Sf9T8//oB/Vz/tf47/Xe2h+3vuo/c79g/cJ/Zf9L+3HvC/8L9yPd9/bf+B+2PwE/0P/Lf+/15vYz/eT2Ff3I///s//+L9x/+n' +
    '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' +
    'ZVNdA/rvAAAAAAA=' ;

  function iniciar() {
    var caixa = document.getElementById('relogio-widget');
    if (!caixa) return;
    var canvas = caixa.querySelector('canvas');
    var digital = caixa.querySelector('.relogio-widget-hora');
    var ctx = canvas.getContext('2d');
    var arte = new Image();
    var artePronta = false;
    arte.onload = function () { artePronta = true; desenhar(new Date()); };
    arte.src = ARTE;
    var ultimoSegundo = -1;

    function ponteiro(cx, cy, raio, anguloGraus, comp, cauda, larg, cor) {
      var a = (anguloGraus - 90) * Math.PI / 180;
      var px = Math.cos(a), py = Math.sin(a);
      var nx = -py, ny = px;
      ctx.beginPath();
      ctx.moveTo(cx - px * cauda + nx * larg * 0.5, cy - py * cauda + ny * larg * 0.5);
      ctx.lineTo(cx + px * comp * 0.82 + nx * larg * 0.32, cy + py * comp * 0.82 + ny * larg * 0.32);
      ctx.lineTo(cx + px * comp, cy + py * comp);
      ctx.lineTo(cx + px * comp * 0.82 - nx * larg * 0.32, cy + py * comp * 0.82 - ny * larg * 0.32);
      ctx.lineTo(cx - px * cauda - nx * larg * 0.5, cy - py * cauda - ny * larg * 0.5);
      ctx.closePath();
      ctx.fillStyle = cor;
      ctx.shadowColor = 'rgba(0,0,0,.45)';
      ctx.shadowBlur = raio * 0.03;
      ctx.shadowOffsetY = raio * 0.015;
      ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    }
    function desenhar(agora) {
      var leve = document.documentElement.classList.contains('simples');
      var dpr = Math.min(window.devicePixelRatio || 1, leve ? 1 : 2);
      var ladoCss = canvas.clientWidth || 84;
      var lado = Math.round(ladoCss * dpr);
      if (canvas.width !== lado) { canvas.width = lado; canvas.height = lado; }
      var cx = lado / 2, cy = lado / 2, raio = lado / 2;
      ctx.clearRect(0, 0, lado, lado);
      if (artePronta) ctx.drawImage(arte, 0, 0, lado, lado);
      else { ctx.beginPath(); ctx.arc(cx, cy, raio * 0.98, 0, 7); ctx.fillStyle = '#e8b400'; ctx.fill(); }
      var ang = angulosData(agora);
      ponteiro(cx, cy, raio, ang.hora, raio * 0.52, raio * 0.10, raio * 0.085, '#15151a');
      ponteiro(cx, cy, raio, ang.minuto, raio * 0.76, raio * 0.12, raio * 0.065, '#15151a');
      ponteiro(cx, cy, raio, ang.segundo, raio * 0.82, raio * 0.26, raio * 0.028, '#d81e26');
      ctx.beginPath(); ctx.arc(cx, cy, raio * 0.075, 0, 7); ctx.fillStyle = '#15151a'; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, raio * 0.038, 0, 7); ctx.fillStyle = '#d81e26'; ctx.fill();
      if (agora.getSeconds() !== ultimoSegundo) {
        ultimoSegundo = agora.getSeconds();
        var texto = textoHora(agora);
        if (digital) digital.textContent = texto;
        caixa.setAttribute('aria-label', 'Hora do aparelho: ' + texto);
        caixa.title = 'Hora do aparelho: ' + texto;
      }
    }
    function quadro() {
      var painel = document.getElementById('dashboard-mestre');
      var visivel = painel && !painel.classList.contains('hidden') && !document.hidden;
      if (visivel) desenhar(new Date());
      if (document.documentElement.classList.contains('simples')) {
        setTimeout(quadro, 250);
      } else {
        requestAnimationFrame(quadro);
      }
    }
    desenhar(new Date());
    quadro();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
