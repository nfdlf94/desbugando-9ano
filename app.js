"use strict";
/* =====================================================================
   PWA DO ALUNO — protótipo do piloto
   Consome o mesmo JSON canônico que a plataforma definitiva vai consumir.
   Sem build, sem framework: roda como arquivo estático.
   ===================================================================== */

const APP = {
  indice: null,
  volumes: {},          // numero -> json completo
  porCodigo: {},        // M9-17 -> {conteudo, volume}
  videos: {},           // M9-17 -> [{youtube_id, ...}]
  quizAtual: null,
};

/* ---------------------------------------------------------------- guarda */
const Guarda = {          // persistência tolerante a falhas
  mem: {},
  ler(chave, padrao){
    try { const v = localStorage.getItem(chave); return v ? JSON.parse(v) : padrao; }
    catch(e){ return chave in this.mem ? this.mem[chave] : padrao; }
  },
  gravar(chave, valor){
    this.mem[chave] = valor;
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch(e){}
  }
};
const progresso = () => Guarda.ler('progresso', {});
function salvarProgresso(codigo, dados){
  const p = progresso();
  p[codigo] = Object.assign({}, p[codigo], dados);
  Guarda.gravar('progresso', p);
}

/* ---------------------------------------------------------------- util */
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/** markdown mínimo: **negrito**, *itálico*, ^2 e _1 */
function mdHtml(t){
  if (!t) return '';
  let s = esc(t);
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  s = s.replace(/\^(\d+|\{[^}]+\})/g, (m,g) => `<sup>${g.replace(/[{}]/g,'')}</sup>`);
  s = s.replace(/_(\d+|\{[^}]+\})/g, (m,g) => `<sub>${g.replace(/[{}]/g,'')}</sub>`);
  return s.replace(/\n/g, '<br>');
}
const mmss = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;

/* ---------------------------------------------------------------- carga */
async function carregar(){
  APP.indice = await (await fetch('dados/indice.json')).json();
  await Promise.all(APP.indice.volumes.map(async v => {
    const j = await (await fetch('dados/' + v.arquivo)).json();
    APP.volumes[v.numero] = j;
    j.capitulos[0].conteudos.forEach(c => APP.porCodigo[c.codigo_curto] = {c, vol:v.numero});
  }));
  try {
    const r = await fetch('dados/videos-publicados.json');
    if (r.ok){
      const j = await r.json();
      j.conteudos.forEach(c => APP.videos[c.codigo_curto] =
        c.videos.filter(v => v.estado === 'publicado' || v.posicao === 1));
    }
  } catch(e){ /* catálogo de vídeos ainda não publicado */ }
}

/* ---------------------------------------------------------------- rotas */
function rota(){
  const h = location.hash.replace(/^#\/?/, '') || '';
  const p = h.split('/').filter(Boolean);
  if (!p.length) return telaTrilha();
  if (p[0] === 'v') return telaVolume(+p[1]);
  if (p[0] === 'c' && p[2] === 'quiz') return telaQuiz(p[1]);
  if (p[0] === 'c') return telaConteudo(p[1]);
  if (p[0] === 'buscar') return telaBusca();
  if (p[0] === 'progresso') return telaProgresso();
  if (p[0] === 'tutor') return telaTutor();
  return telaTrilha();
}
const irPara = h => { location.hash = h; };

function moldura({voltar, migalha, titulo, corpo, aba}){
  $('#topo').innerHTML = `
    ${voltar ? `<button class="voltar" onclick="location.hash='${voltar}'" aria-label="Voltar">‹</button>` : ''}
    <h1>${migalha ? `<span class="migalha">${esc(migalha)}</span>` : ''}${esc(titulo)}</h1>`;
  $('#main').innerHTML = corpo;
  document.querySelectorAll('.abas button').forEach(b =>
    b.classList.toggle('ativa', b.dataset.aba === aba));
  window.scrollTo(0,0);
}

/* ---------------------------------------------------------------- trilha */
function estadoConteudo(cod){
  const p = progresso()[cod];
  if (!p) return {rotulo:'', pct:0};
  if (p.quiz_pct != null) return {rotulo:`quiz ${p.quiz_pct}%`, pct:100};
  if (p.visto) return {rotulo:'visitado', pct:50};
  return {rotulo:'', pct:0};
}
function pctVolume(num){
  const cs = APP.volumes[num].capitulos[0].conteudos;
  const soma = cs.reduce((a,c) => a + estadoConteudo(c.codigo_curto).pct, 0);
  return Math.round(soma / cs.length);
}

function telaTrilha(){
  const p = progresso();
  const ultimo = Guarda.ler('ultimo', null);
  let html = '';
  if (ultimo && APP.porCodigo[ultimo]){
    const {c, vol} = APP.porCodigo[ultimo];
    html += `<button class="cartao destaque" onclick="location.hash='#/c/${c.codigo_curto}'">
      <p>CONTINUAR DE ONDE PAROU</p>
      <h3>${esc(c.codigo_curto)} — ${esc(c.titulo)}</h3>
      <p>Volume ${vol} · ${esc(APP.volumes[vol].volume.titulo)}</p></button>`;
  }
  html += '<h2 class="secao">Seus volumes</h2>';
  APP.indice.volumes.forEach(v => {
    const pct = pctVolume(v.numero);
    html += `<button class="cartao" onclick="location.hash='#/v/${v.numero}'">
      <div class="entre"><h3>Volume ${v.numero} — ${esc(v.titulo)}</h3>
        <span class="pct">${pct}%</span></div>
      <p>${v.conteudos.length} aulas</p>
      <div class="barra"><i style="width:${pct}%"></i></div></button>`;
  });
  const feitos = Object.values(p).filter(x => x.quiz_pct != null).length;
  html += `<div class="rodape-nota">${feitos} de 50 aulas com quiz respondido</div>`;
  moldura({titulo:'Sua trilha', corpo:html, aba:'trilha'});
}

function telaVolume(num){
  const v = APP.volumes[num];
  let html = `<div class="objetivo">${esc(v.volume.descricao)}</div>`;
  v.capitulos[0].conteudos.forEach(c => {
    const e = estadoConteudo(c.codigo_curto);
    html += `<button class="cartao" onclick="location.hash='#/c/${c.codigo_curto}'">
      <div class="entre">
        <div><span class="codigo">${esc(c.codigo_curto)}</span>
          <h3 style="margin-top:6px">${esc(c.titulo)}</h3></div>
        ${e.rotulo ? `<span class="pct">${esc(e.rotulo)}</span>` : ''}
      </div>
      <p>${c.subtopicos.length} tópicos · ${c.exemplos.length} exemplos ·
         ${c.questoes.length} questões · pág. ${c.pagina_pdf}</p></button>`;
  });
  moldura({voltar:'#/', migalha:'Matemática · 9º ano',
           titulo:`Volume ${num} — ${v.volume.titulo}`, corpo:html, aba:'trilha'});
}

/* ---------------------------------------------------------------- conteúdo */
function telaConteudo(cod){
  const reg = APP.porCodigo[cod];
  if (!reg) return telaTrilha();
  const {c, vol} = reg;
  Guarda.gravar('ultimo', cod);
  salvarProgresso(cod, {visto:true, visto_em:Date.now()});

  const vids = APP.videos[cod] || [];
  let html = '';

  if (c.objetivo_aula)
    html += `<div class="objetivo"><b>Nesta aula:</b> ${mdHtml(c.objetivo_aula)}</div>`;

  if (vids.length){
    const v = vids[0];
    html += `<div class="video" id="video" onclick="tocar('${v.youtube_id}')">
        <img src="https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg" alt="">
        <div class="play">▶</div></div>
      <p class="rodape-nota" style="text-align:left;margin:0 0 14px">
        ${esc(v.canal || '')} · ${v.duracao_seg ? mmss(v.duracao_seg) : ''}</p>`;
  } else {
    html += `<div class="video-vazio">Estamos escolhendo a melhor explicação em vídeo
             para este assunto.<br>O resumo, os exemplos e o quiz já estão disponíveis.</div>`;
  }

  if (c.subtopicos.length){
    html += '<h2 class="secao">Resumo da aula</h2>';
    c.subtopicos.forEach(s => {
      const texto = (s.texto_md || []).join('\n\n');
      if (!texto) return;
      html += `<details><summary>${esc(s.titulo)}</summary>
        <div class="conteudo">${mdHtml(texto)}</div></details>`;
    });
  }

  (c.formulas || []).slice(0,4).forEach(f =>
    html += `<div class="formula">${mdHtml(f.join('\n'))}</div>`);

  const caixas = (c.destaques || []).filter(d => ['dica','erro','obs','def'].includes(d.tipo));
  if (caixas.length){
    html += '<h2 class="secao">Fique atento</h2>';
    caixas.slice(0,4).forEach(d => {
      const rot = {dica:'DICA', erro:'ERRO COMUM', obs:'OBSERVAÇÃO', def:'DEFINIÇÃO'}[d.tipo];
      html += `<div class="caixa ${d.tipo}"><b class="rotulo">${d.titulo ? esc(d.titulo) : rot}</b>
        ${d.linhas_md.map(l => mdHtml(l)).join('<br>')}</div>`;
    });
  }

  if (c.exemplos.length){
    html += '<h2 class="secao">Exemplos resolvidos</h2>';
    c.exemplos.forEach(ex => {
      let passos = '';
      ex.passos.forEach(p => {
        passos += '<div class="passo">';
        if (p.titulo) passos += `<div class="rot">${esc(p.titulo)}</div>`;
        if (p.comentario_md) passos += `<div>${mdHtml(p.comentario_md)}</div>`;
        if (p.linhas_md && p.linhas_md.length)
          passos += `<div class="calc">${p.linhas_md.map(mdHtml).join('\n')}</div>`;
        passos += '</div>';
      });
      html += `<details><summary>Exemplo ${ex.numero}</summary><div class="conteudo">
        <div>${mdHtml(ex.enunciado_md)}</div>${passos}
        ${ex.resposta_md ? `<div class="resposta">${mdHtml(ex.resposta_md)}</div>` : ''}
        </div></details>`;
    });
  }

  if (c.exercicios.length){
    html += '<h2 class="secao">Exercícios</h2>';
    c.exercicios.forEach(ex => {
      html += `<details><summary>Exercício ${ex.numero}</summary><div class="conteudo">
        <div>${mdHtml(ex.enunciado_md)}</div>
        <div class="rot" style="color:var(--orange);margin-top:12px">Resolução</div>
        <div class="calc">${mdHtml(ex.resolucao_md || '')}</div>
        ${ex.resposta_md ? `<div class="resposta">${mdHtml(ex.resposta_md)}</div>` : ''}
        </div></details>`;
    });
  }

  html += '<h2 class="secao">Testar o que aprendi</h2>';
  html += `<button class="btn btn-principal" onclick="location.hash='#/c/${cod}/quiz'">
             Fazer o quiz (${c.questoes.length} questões)</button>`;
  html += `<button class="btn btn-sec">↩ Voltar à apostila — Volume ${vol}, pág. ${c.pagina_pdf}</button>`;

  moldura({voltar:`#/v/${vol}`, migalha:`Volume ${vol} · ${c.codigo_curto}`,
           titulo:c.titulo, corpo:html, aba:'trilha'});
}

function tocar(id){
  $('#video').innerHTML =
    `<iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=1"
      allow="accelerometer;autoplay;encrypted-media;picture-in-picture" allowfullscreen></iframe>`;
  $('#video').onclick = null;
}

/* ---------------------------------------------------------------- quiz */
function telaQuiz(cod){
  const {c, vol} = APP.porCodigo[cod];
  APP.quizAtual = {cod, vol, i:0, acertos:0, respostas:[], questoes:c.questoes};
  desenharQuestao();
}

function desenharQuestao(){
  const q = APP.quizAtual;
  const questao = q.questoes[q.i];
  let alts = '';
  questao.alternativas.forEach((a, k) => {
    alts += `<button class="alt" id="alt${k}" onclick="responder(${k})">
      <span class="letra">${a.letra})</span><span>${mdHtml(a.texto_md)}</span></button>`;
  });
  moldura({
    voltar:`#/c/${q.cod}`, migalha:`${q.cod} · quiz`,
    titulo:`Questão ${q.i+1} de ${q.questoes.length}`,
    corpo:`<div class="progresso-quiz">Acertos até aqui: ${q.acertos}</div>
      <div class="barra" style="margin-bottom:14px"><i style="width:${100*q.i/q.questoes.length}%"></i></div>
      <div class="enunciado">${mdHtml(questao.enunciado_md)}</div>
      ${alts}<div id="feedback"></div>`,
    aba:'trilha'
  });
}

function responder(k){
  const q = APP.quizAtual;
  const questao = q.questoes[q.i];
  const certa = questao.alternativas.findIndex(a => a.correta);
  const acertou = k === certa;
  if (acertou) q.acertos++;
  q.respostas.push({numero:questao.numero, escolha:k, acertou});

  questao.alternativas.forEach((a, n) => {
    const b = document.getElementById('alt' + n);
    b.disabled = true;
    if (n === certa) b.classList.add('certa');
    else if (n === k) b.classList.add('errada');
  });

  const explicacao = questao.resolucao_md || '';
  $('#feedback').innerHTML = `
    <div class="explica ${acertou ? 'ok' : 'nao'}">
      <b>${acertou ? '✓ Isso mesmo!' : '✗ Não é essa.'}</b><br><br>
      ${mdHtml(explicacao)}
      ${questao.resposta_md ? `<br><br><b>${mdHtml(questao.resposta_md)}</b>` : ''}
    </div>
    <button class="btn btn-principal" onclick="proxima()">
      ${q.i + 1 < q.questoes.length ? 'Próxima questão' : 'Ver resultado'}</button>`;
  $('#feedback').scrollIntoView({behavior:'smooth', block:'nearest'});
}

function proxima(){
  const q = APP.quizAtual;
  q.i++;
  if (q.i < q.questoes.length) desenharQuestao();
  else telaResultado();
}

function telaResultado(){
  const q = APP.quizAtual;
  const pct = Math.round(100 * q.acertos / q.questoes.length);
  const anterior = (progresso()[q.cod] || {}).quiz_pct;
  salvarProgresso(q.cod, {
    quiz_pct: anterior != null ? Math.max(anterior, pct) : pct,
    quiz_ultimo: pct, quiz_em: Date.now(),
    tentativas: ((progresso()[q.cod] || {}).tentativas || 0) + 1
  });
  const msg = pct === 100 ? 'Gabaritou! Pode seguir para a próxima aula.'
            : pct >= 60  ? 'Bom resultado. Revise o que errou e siga.'
            : 'Vale reassistir ao vídeo e refazer os exemplos antes de tentar de novo.';
  const erradas = q.respostas.filter(r => !r.acertou).map(r => r.numero);
  moldura({
    voltar:`#/c/${q.cod}`, migalha:q.cod, titulo:'Resultado',
    corpo:`<div class="placar">${q.acertos}/${q.questoes.length}</div>
      <p style="text-align:center;color:var(--gray);margin-bottom:6px">${pct}% de acerto</p>
      ${anterior != null && pct > anterior
        ? `<p style="text-align:center;color:var(--green);font-weight:700">
             melhorou ${pct - anterior} pontos desde a última vez</p>` : ''}
      <div class="objetivo" style="margin-top:16px">${msg}</div>
      ${erradas.length ? `<p class="rodape-nota" style="text-align:left">
         Errou as questões: ${erradas.join(', ')}</p>` : ''}
      <button class="btn btn-principal" onclick="telaQuiz('${q.cod}')">Refazer o quiz</button>
      <button class="btn btn-sec" onclick="location.hash='#/c/${q.cod}'">Voltar à aula</button>
      <button class="btn btn-sec" onclick="location.hash='#/v/${q.vol}'">Escolher outra aula</button>`,
    aba:'trilha'
  });
}

/* ---------------------------------------------------------------- busca */
function telaBusca(){
  moldura({titulo:'Buscar', aba:'buscar', corpo:`
    <input class="campo" id="q" placeholder="assunto, código da aula (M9-17)…"
           oninput="buscar(this.value)" autocomplete="off">
    <div id="resultados"><div class="vazio">
      Digite um assunto — “Bhaskara”, “porcentagem”, “Pitágoras” —
      ou o código impresso no cabeçalho da aula.</div></div>`});
  setTimeout(() => $('#q') && $('#q').focus(), 60);
}

function normalizar(t){
  return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
}

function buscar(termo){
  const t = normalizar(termo.trim());
  if (t.length < 2){ $('#resultados').innerHTML = ''; return; }
  const achados = [];
  Object.values(APP.porCodigo).forEach(({c, vol}) => {
    let pontos = 0, onde = [];
    if (normalizar(c.codigo_curto).includes(t)) pontos += 100;
    if (normalizar(c.titulo).includes(t)) { pontos += 50; onde.push('título'); }
    if (normalizar(c.tema || '').includes(t)) pontos += 30;
    (c.subtopicos || []).forEach(s => {
      if (normalizar(s.titulo).includes(t)) { pontos += 20; onde.push(s.titulo); }
    });
    (c.termos_busca_video || []).forEach(x => { if (normalizar(x).includes(t)) pontos += 10; });
    if (pontos) achados.push({c, vol, pontos, onde:[...new Set(onde)].slice(0,2)});
  });
  achados.sort((a,b) => b.pontos - a.pontos);
  $('#resultados').innerHTML = achados.length
    ? achados.slice(0,20).map(({c, vol, onde}) => `
        <button class="cartao" onclick="location.hash='#/c/${c.codigo_curto}'">
          <div class="entre"><div>
            <span class="codigo">${esc(c.codigo_curto)}</span>
            <h3 style="margin-top:6px">${esc(c.titulo)}</h3></div></div>
          <p>Volume ${vol} · pág. ${c.pagina_pdf}${onde.length
            ? ' · ' + onde.map(esc).join(' · ') : ''}</p></button>`).join('')
    : `<div class="vazio">Nada encontrado para “${esc(termo)}”.</div>`;
}

/* ---------------------------------------------------------------- progresso */
function telaProgresso(){
  const p = progresso();
  const feitos = Object.entries(p).filter(([,x]) => x.quiz_pct != null);
  const visitados = Object.keys(p).length;
  const media = feitos.length
    ? Math.round(feitos.reduce((a,[,x]) => a + x.quiz_pct, 0) / feitos.length) : 0;

  let porVolume = '';
  APP.indice.volumes.forEach(v => {
    const pct = pctVolume(v.numero);
    porVolume += `<div class="cartao"><div class="entre">
        <h3>Volume ${v.numero} — ${esc(v.titulo)}</h3><span class="pct">${pct}%</span></div>
      <div class="barra"><i style="width:${pct}%"></i></div></div>`;
  });

  const fracos = feitos.filter(([,x]) => x.quiz_pct < 60)
    .sort((a,b) => a[1].quiz_pct - b[1].quiz_pct).slice(0,5);

  moldura({titulo:'Seu progresso', aba:'progresso', corpo:`
    <div class="cartao destaque">
      <p>DESEMPENHO GERAL</p>
      <h3 style="font-size:30px;margin:6px 0">${media}%</h3>
      <p>${feitos.length} quizzes respondidos · ${visitados} aulas visitadas</p></div>
    <h2 class="secao">Por volume</h2>${porVolume}
    ${fracos.length ? `<h2 class="secao">Vale reforçar</h2>` + fracos.map(([cod, x]) => {
      const r = APP.porCodigo[cod]; if (!r) return '';
      return `<button class="cartao" onclick="location.hash='#/c/${cod}'">
        <div class="entre"><div><span class="codigo">${esc(cod)}</span>
          <h3 style="margin-top:6px">${esc(r.c.titulo)}</h3></div>
          <span class="pct" style="color:var(--red)">${x.quiz_pct}%</span></div></button>`;
    }).join('') : ''}
    <div class="rodape-nota">Os dados ficam neste aparelho. Nada é enviado para fora.</div>`});
}

/* ---------------------------------------------------------------- tutor */
function telaTutor(){
  moldura({titulo:'Tutor', aba:'tutor', corpo:`
    <div class="vazio" style="padding-top:26px">
      <div style="font-size:44px">💬</div>
      <h3 style="color:var(--navy);margin:10px 0">Tutor de dúvidas</h3>
      <p>Ainda não está disponível neste protótipo: ele precisa da plataforma
         completa no ar, porque as respostas são geradas no servidor a partir do
         texto da própria apostila.</p>
      <p style="margin-top:14px">Por enquanto, use a busca para achar o assunto e
         reveja o resumo, os exemplos e o vídeo da aula.</p>
      <button class="btn btn-sec" style="margin-top:20px"
              onclick="location.hash='#/buscar'">Ir para a busca</button>
    </div>`});
}

/* ---------------------------------------------------------------- início */
window.addEventListener('hashchange', rota);
window.addEventListener('online',  () => $('#offline').hidden = true);
window.addEventListener('offline', () => $('#offline').hidden = false);

(async function inicio(){
  try {
    await carregar();
  } catch(e){
    $('#main').innerHTML = `<div class="vazio">Não conseguimos carregar o conteúdo.
      <br><br><button class="btn btn-sec" onclick="location.reload()">Tentar de novo</button></div>`;
    return;
  }
  $('#offline').hidden = navigator.onLine;
  rota();
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('sw.js').catch(() => {});
})();
