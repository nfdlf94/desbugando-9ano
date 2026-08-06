"use strict";
/* =====================================================================
   DESBUGANDO A MATEMÁTICA — app do aluno
   A apostila inteira dentro do aplicativo: teoria, exemplos, exercícios
   com resolução passo a passo, quiz e simulado.
   ===================================================================== */

const VERSAO_APP = "v12 · 06/08/2026";

const APP = { indice:null, volumes:{}, porCodigo:{}, videos:{}, quiz:null,
              simuladoFinal:null };

const Guarda = {
  mem:{},
  ler(k, p){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : p; }
             catch(e){ return k in this.mem ? this.mem[k] : p; } },
  gravar(k, v){ this.mem[k] = v; try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
const progresso = () => Guarda.ler('progresso', {});
function salvar(cod, d){
  const p = progresso();
  p[cod] = Object.assign({}, p[cod], d);
  Guarda.gravar('progresso', p);
}

const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"]/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* Frações escritas como a/b ficavam feias e difíceis de ler para quem tem 14
   anos. Aqui viram fração de verdade, com traço horizontal. */
function fracoes(html){
  const UNIDADES = /^(h|s|min|kg|g|m|cm|km|mL|L|ano|anos|dia|dias|mês|voltas|pessoas)$/i;
  const PEDACO = /(\([^()]{1,22}\)|[A-Za-zÀ-ÿ0-9²³√π^_·,.+\-]{1,14})/.source;
  const RE = new RegExp(PEDACO + '\\s*\\/\\s*' + PEDACO, 'g');
  // Percorre só os TRECHOS DE TEXTO: mexer dentro de uma tag quebrava o HTML.
  return html.split(/(<[^>]+>)/).map(function(parte){
    if (parte.startsWith('<')) return parte;
    return parte.replace(RE, function(todo, cima, baixo){
      if (UNIDADES.test(baixo)) return todo;              // km/h continua km/h
      const tira = x => x.replace(/^\((.*)\)$/, '$1');
      return '<span class="frac"><span class="n">' + tira(cima) +
             '</span><span class="d">' + tira(baixo) + '</span></span>';
    });
  }).join('');
}

/* Enunciados com itens a) b) c) vinham todos na mesma linha, o que fica
   ilegível no celular. Cada item passa a ocupar a sua própria linha. */
function quebrarItens(t){
  const marcas = String(t).match(/(^|\s)[a-h]\)\s/g);
  if (!marcas || marcas.length < 2) return t;
  return String(t).replace(/(^|[^\n])\s+([a-h]\)\s)/g, '$1\n$2');
}

function inline(t){
  let s = esc(t);
  s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  s = s.replace(/\^(\d+|\{[^}]+\}|[a-z])/g, (m,g) => '<sup>' + g.replace(/[{}]/g,'') + '</sup>');
  s = s.replace(/_(\d+|\{[^}]+\})/g, (m,g) => '<sub>' + g.replace(/[{}]/g,'') + '</sub>');
  return fracoes(s);
}

/* Converte o texto da apostila em HTML, montando TABELAS de verdade quando as
   linhas vêm separadas por barras — antes elas apareciam cruas na tela. */
function mdHtml(t){
  if (!t) return '';
  const linhas = String(quebrarItens(t)).split('\n');
  let out = '', tabela = [], lista = [];
  const fechaTabela = () => {
    if (!tabela.length) return;
    const cab = tabela[0], corpo = tabela.slice(1);
    out += '<div class="rolagem"><table><thead><tr>' +
      cab.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
      corpo.map(l => '<tr>' + l.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
    tabela = [];
  };
  const fechaLista = () => {
    if (!lista.length) return;
    out += '<ul>' + lista.map(i => '<li>' + inline(i) + '</li>').join('') + '</ul>';
    lista = [];
  };
  for (const bruta of linhas){
    const l = bruta.trim();
    if (!l){ fechaTabela(); fechaLista(); continue; }
    if (l.includes(' | ')){ fechaLista(); tabela.push(l.split('|').map(c => c.trim())); continue; }
    fechaTabela();
    if (/^[-•]\s+/.test(l)){ lista.push(l.replace(/^[-•]\s+/, '')); continue; }
    fechaLista();
    out += '<p>' + inline(l) + '</p>';
  }
  fechaTabela(); fechaLista();
  return out;
}

const calcHtml = linhas => '<div class="calc">' + linhas.map(inline).join('<br>') + '</div>';

/* Resolução passo a passo: alterna explicação e conta, como na apostila. */
function resolucaoHtml(item){
  if (item.resolucao && item.resolucao.length){
    return item.resolucao.map(b => b.tipo === 'calculo'
      ? calcHtml(b.linhas) : '<p>' + inline(b.conteudo) + '</p>').join('');
  }
  return item.resolucao_md ? calcHtml(String(item.resolucao_md).split('\n')) : '';
}

async function carregar(){
  APP.indice = await (await fetch('indice.json')).json();
  await Promise.all(APP.indice.volumes.map(async v => {
    const j = await (await fetch(v.arquivo)).json();
    APP.volumes[v.numero] = j;
    j.capitulos[0].conteudos.forEach(c => APP.porCodigo[c.codigo_curto] = {c, vol:v.numero});
  }));
  try{
    const r = await fetch('simulado-final.json');
    if (r.ok) APP.simuladoFinal = await r.json();
  }catch(e){}
  try{
    const r = await fetch('videos-publicados.json');
    if (r.ok){
      const j = await r.json();
      j.conteudos.forEach(c => APP.videos[c.codigo_curto] = c.videos);
    }
  }catch(e){}
}

function rota(){
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (!p.length) return telaTrilha();
  if (p[0] === 'v') return telaVolume(+p[1]);
  if (p[0] === 's') return telaSimulado(+p[1]);
  if (p[0] === 'final') return telaSimuladoFinal();
  if (p[0] === 'material') return telaMaterial();
  if (p[0] === 'buscar') return telaBusca();
  if (p[0] === 'progresso') return telaProgresso();
  if (p[0] === 'tutor') return telaTutor();
  if (p[0] === 'c'){
    let aba = p[2] || 'aula';
    // nomes antigos continuam funcionando (links já compartilhados)
    if (aba === 'exemplos') aba = 'resolvidos';
    if (aba === 'exercicios') aba = 'fixacao';
    if (aba === 'quiz' || aba === 'simulado') return telaQuiz(p[1]);
    return telaConteudo(p[1], aba);
  }
  return telaTrilha();
}

function moldura(o){
  $('#topo').innerHTML =
    (o.voltar ? '<button class="voltar" onclick="location.hash=\'' + o.voltar +
                '\'" aria-label="Voltar">&lsaquo;</button>' : '') +
    '<h1>' + (o.migalha ? '<span class="migalha">' + esc(o.migalha) + '</span>' : '') +
    esc(o.titulo) + '</h1>';
  $('#main').innerHTML = o.corpo;
  document.querySelectorAll('.abas button').forEach(b =>
    b.classList.toggle('ativa', b.dataset.aba === o.aba));
  window.scrollTo(0,0);
}

/* ---------------------------------------------------------------- trilha */
function estadoConteudo(cod){
  const p = progresso()[cod] || {};
  let n = 0;
  if (p.leu) n += 40;
  if (p.exercicios) n += 20;
  if (p.quiz_pct != null) n += 40;
  return Math.min(100, n);
}
function pctVolume(n){
  const cs = APP.volumes[n].capitulos[0].conteudos;
  return Math.round(cs.reduce((a,c) => a + estadoConteudo(c.codigo_curto), 0) / cs.length);
}

function telaTrilha(){
  const ultimo = Guarda.ler('ultimo', null);
  let html = '';
  if (ultimo && APP.porCodigo[ultimo]){
    const r = APP.porCodigo[ultimo];
    html += '<button class="cartao destaque" onclick="location.hash=\'#/c/' + r.c.codigo_curto + '\'">' +
      '<p>CONTINUAR DE ONDE PAROU</p><h3>' + esc(r.c.codigo_curto) + ' — ' + esc(r.c.titulo) +
      '</h3><p>Volume ' + r.vol + ' · ' + esc(APP.volumes[r.vol].volume.titulo) + '</p></button>';
  }
  html += '<h2 class="secao">A apostila completa</h2>';
  APP.indice.volumes.forEach(v => {
    const pct = pctVolume(v.numero);
    html += '<button class="cartao" onclick="location.hash=\'#/v/' + v.numero + '\'">' +
      '<div class="entre"><h3>Volume ' + v.numero + ' — ' + esc(v.titulo) + '</h3>' +
      '<span class="pct">' + pct + '%</span></div><p>' + v.conteudos.length +
      ' aulas · exercícios · quiz · simulado</p>' +
      '<div class="barra"><i style="width:' + pct + '%"></i></div></button>';
  });
  if (APP.simuladoFinal){
    const r = progresso()['SIM-FINAL'] || {};
    html += '<h2 class="secao">Prova completa</h2>' +
      '<button class="cartao destaque" onclick="location.hash=\'#/final\'">' +
      '<p>SIMULADO FINAL</p><h3>40 questões · 3 horas</h3><p>' +
      (r.quiz_pct != null ? 'Melhor resultado: ' + r.quiz_pct + '%'
                          : 'No formato do exame de seleção') + '</p></button>';
  }
  html += '<h2 class="secao">Material para imprimir</h2>' +
    '<button class="cartao" onclick="location.hash=\'#/material\'">' +
    '<h3>📄 Baixar a apostila em PDF</h3>' +
    '<p>Volumes completos, aulas avulsas e o caderno de provas</p></button>';
  html += '<p class="versao">' + VERSAO_APP + '</p>';
  moldura({titulo:'Sua trilha', corpo:html, aba:'trilha'});
}

function telaVolume(num){
  const v = APP.volumes[num];
  let html = '<div class="objetivo">' + esc(v.volume.descricao) + '</div>';
  v.capitulos[0].conteudos.forEach(c => {
    const pct = estadoConteudo(c.codigo_curto);
    const temVideo = (APP.videos[c.codigo_curto] || []).length;
    html += '<button class="cartao" onclick="location.hash=\'#/c/' + c.codigo_curto + '\'">' +
      '<div class="entre"><div><span class="codigo">' + esc(c.codigo_curto) + '</span>' +
      '<h3 style="margin-top:6px">' + esc(c.titulo) + '</h3></div>' +
      '<span class="pct">' + (pct ? pct + '%' : '') + '</span></div><p>' +
      (temVideo ? '▶ vídeo · ' : '') + c.subtopicos.length + ' tópicos · ' +
      c.exemplos.length + ' exemplos · ' + (c.exercicios.length + c.questoes.length) +
      ' questões</p>' + (pct ? '<div class="barra"><i style="width:' + pct + '%"></i></div>' : '') +
      '</button>';
  });
  const sim = v.simulado_do_volume;
  if (sim && sim.questoes.length){
    const r = progresso()['SIM-' + num] || {};
    html += '<h2 class="secao">Ao terminar o volume</h2>' +
      '<button class="cartao destaque" onclick="location.hash=\'#/s/' + num + '\'">' +
      '<p>SIMULADO DO VOLUME</p><h3>' + sim.questoes.length +
      ' questões no estilo da prova</h3><p>' +
      (r.quiz_pct != null ? 'Melhor resultado: ' + r.quiz_pct + '%' : 'Ainda não respondido') +
      '</p></button>';
  }
  html += '<button class="cartao" onclick="location.hash=\'#/material\'">' +
    '<h3>📄 Baixar este volume em PDF</h3></button>';
  moldura({voltar:'#/', migalha:'Matemática · 9º ano',
           titulo:'Volume ' + num + ' — ' + v.volume.titulo, corpo:html, aba:'trilha'});
}

/* ---------------------------------------------------------------- aula */
const ABAS_AULA = [['aula','Aula'],['resolvidos','Resolvidos'],
                   ['fixacao','Fixação'],['simulado','Simulado']];

function barraAbas(cod, atual){
  return '<div class="subabas">' + ABAS_AULA.map(function(par){
    const k = par[0], r = par[1];
    return '<button class="' + (k === atual ? 'on' : '') + '" onclick="location.hash=\'#/c/' +
      cod + (k === 'aula' ? '' : '/' + k) + '\'">' + r + '</button>';
  }).join('') + '</div>';
}

function telaConteudo(cod, aba){
  const reg = APP.porCodigo[cod];
  if (!reg) return telaTrilha();
  const c = reg.c, vol = reg.vol;
  Guarda.gravar('ultimo', cod);
  let corpo = barraAbas(cod, aba);
  if (aba === 'resolvidos') corpo += blocoExemplos(c);
  else if (aba === 'fixacao') corpo += blocoExercicios(c);
  else corpo += blocoAula(c, vol, cod);
  moldura({voltar:'#/v/' + vol, migalha:'Volume ' + vol + ' · ' + cod,
           titulo:c.titulo, corpo:corpo, aba:'trilha'});
}

function figurasHtml(lista){
  if (!lista || !lista.length) return '';
  return lista.map(f =>
    '<figure class="figura"><img src="' + f.arquivo + '" alt="' +
    esc(f.legenda || 'figura da aula') + '" loading="lazy">' +
    (f.legenda ? '<figcaption>' + inline(f.legenda) + '</figcaption>' : '') +
    '</figure>').join('');
}

function blocoAula(c, vol, cod){
  salvar(cod, {leu:true, visto_em:Date.now()});
  let html = '';
  if (c.objetivo_aula)
    html += '<div class="objetivo"><b>Nesta aula:</b> ' + inline(c.objetivo_aula) + '</div>';
  const vids = APP.videos[cod] || [];
  if (vids.length){
    const v = vids[0];
    html += '<div class="video" id="video" onclick="tocar(\'' + v.youtube_id + '\')">' +
      '<img src="https://i.ytimg.com/vi/' + v.youtube_id + '/hqdefault.jpg" alt="">' +
      '<div class="play">▶</div></div><p class="legenda">' +
      esc(v.titulo || 'Videoaula') + (v.canal ? ' · ' + esc(v.canal) : '') + '</p>';
    if (vids.length > 1)
      html += '<details class="mini"><summary>Outra explicação (' + (vids.length - 1) +
        ')</summary><div class="conteudo">' + vids.slice(1).map(o =>
          '<button class="linkvid" onclick="tocar(\'' + o.youtube_id + '\')">▶ ' +
          esc(o.titulo || o.youtube_id) + '</button>').join('') + '</div></details>';
  }
  const figs = (c.figuras || []).slice();
  const pegar = titulo => {
    const saem = figs.filter(f => f.apos === titulo);
    saem.forEach(f => figs.splice(figs.indexOf(f), 1));
    return figurasHtml(saem);
  };

  if (c.introducao_md) html += '<div class="texto">' + mdHtml(c.introducao_md) + '</div>';
  html += pegar('Introdução');

  c.subtopicos.forEach(s => {
    const t = (s.texto_md || []).join('\n\n');
    const img = pegar(s.titulo);
    if (!t && !img) return;
    html += '<section class="topico' + (s.nivel === 2 ? ' n2' : '') + '"><h3>' +
      esc(s.titulo) + '</h3>' + (t ? '<div class="texto">' + mdHtml(t) + '</div>' : '') +
      img + '</section>';
  });
  html += figurasHtml(figs);   // as que não casaram com nenhum trecho
  (c.formulas || []).forEach(f =>
    html += '<div class="formula">' + f.map(inline).join('<br>') + '</div>');
  (c.destaques || []).forEach(d => {
    const rot = {dica:'DICA', erro:'ERRO COMUM', obs:'OBSERVAÇÃO',
                 def:'DEFINIÇÃO', resumo:'RESUMO'}[d.tipo] || 'ATENÇÃO';
    html += '<div class="caixa ' + d.tipo + '"><b class="rotulo">' +
      (d.titulo ? esc(d.titulo) : rot) + '</b>' +
      d.linhas_md.map(l => '<p>' + inline(l) + '</p>').join('') + '</div>';
  });
  html += '<div class="navfim"><button class="btn btn-principal" onclick="location.hash=\'#/c/' +
    cod + '/resolvidos\'">Ver os ' + c.exemplos.length + ' exercícios resolvidos</button>' +
    '<a class="btn btn-sec" href="aula-' + cod + '.pdf" download>' +
    '⬇ Baixar esta aula em PDF</a>' +
    '<p class="nota" style="text-align:center;margin-top:6px">' +
    'Aula ' + c.numero_aula + ' · corresponde à pág. ' + c.pagina_pdf +
    ' do Volume ' + vol + '</p></div>';
  return html;
}

function blocoExemplos(c){
  if (!c.exemplos.length) return '<div class="vazio">Esta aula não tem exemplos resolvidos.</div>';
  let html = '<p class="nota">Estes já vêm resolvidos. Acompanhe cada passo antes de ' +
             'tentar os de fixação.</p>';
  c.exemplos.forEach(ex => {
    let passos = '';
    ex.passos.forEach(p => {
      passos += '<div class="passo">';
      if (p.titulo) passos += '<div class="rot">' + esc(p.titulo) + '</div>';
      if (p.comentario_md) passos += '<p>' + inline(p.comentario_md) + '</p>';
      if (p.linhas_md && p.linhas_md.length) passos += calcHtml(p.linhas_md);
      passos += '</div>';
    });
    html += '<details class="cartao-det"><summary>Resolvido ' + ex.numero + '</summary>' +
      '<div class="conteudo"><div class="enunciado-in">' + mdHtml(ex.enunciado_md) + '</div>' +
      passos + (ex.resposta_md ? '<div class="resposta">' + inline(ex.resposta_md) + '</div>' : '') +
      '</div></details>';
  });
  html += '<div class="navfim"><button class="btn btn-principal" onclick="location.hash=\'#/c/' +
    c.codigo_curto + '/fixacao\'">Agora tente sozinho →</button></div>';
  return html;
}

/* Exercícios: a resolução só aparece DEPOIS que o aluno declara ter tentado. */
function blocoExercicios(c){
  if (!c.exercicios.length) return '<div class="vazio">Esta aula não tem exercícios de fixação.</div>';
  const salvos = (progresso()[c.codigo_curto] || {}).respostas || {};
  let html = '<p class="nota">Resolva no caderno e <b>escreva aqui a sua resposta</b>. ' +
             'A resolução aparece depois — assim você compara o seu caminho com o dela.</p>';
  c.exercicios.forEach(ex => {
    const jaFeito = salvos[ex.numero] != null;
    html += '<div class="cartao-ex"><span class="numero">' + ex.numero + '</span>' +
      '<div class="enunciado-in">' + mdHtml(ex.enunciado_md) + '</div>' +
      '<label class="rotresp" for="resp-' + c.codigo_curto + '-' + ex.numero + '">Sua resposta</label>' +
      '<textarea class="resposta-aluno" id="resp-' + c.codigo_curto + '-' + ex.numero + '" ' +
        'rows="2" placeholder="escreva aqui o que você encontrou" ' +
        'oninput="habilitar(\'' + c.codigo_curto + '\',' + ex.numero + ')">' +
        esc(salvos[ex.numero] || '') + '</textarea>' +
      '<button class="btn btn-principal" id="bt-' + c.codigo_curto + '-' + ex.numero + '" ' +
        (jaFeito ? '' : 'disabled ') + 'onclick="verResolucao(\'' + c.codigo_curto + '\',' +
        ex.numero + ')">Responder e ver a resolução</button>' +
      '<div class="res" id="res-' + c.codigo_curto + '-' + ex.numero + '" hidden></div></div>';
  });
  html += '<div class="navfim"><button class="btn btn-principal" onclick="location.hash=\'#/c/' +
    c.codigo_curto + '/simulado\'">Ir para as questões de simulado →</button></div>';
  return html;
}

/* O botão só libera depois que o aluno escreve alguma coisa. */
function habilitar(cod, num){
  const campo = document.getElementById('resp-' + cod + '-' + num);
  const botao = document.getElementById('bt-' + cod + '-' + num);
  if (botao && !botao.dataset.aberto) botao.disabled = campo.value.trim().length < 1;
}

function verResolucao(cod, num){
  const c = APP.porCodigo[cod].c;
  const ex = c.exercicios.find(e => e.numero === num);
  const campo = document.getElementById('resp-' + cod + '-' + num);
  const minha = campo ? campo.value.trim() : '';
  const alvo = document.getElementById('res-' + cod + '-' + num);
  alvo.innerHTML =
    (minha ? '<div class="minha"><b>Você respondeu:</b> ' + esc(minha) + '</div>' : '') +
    '<div class="rot">Resolução passo a passo</div>' + resolucaoHtml(ex) +
    (ex.resposta_md ? '<div class="resposta">' + inline(ex.resposta_md) + '</div>' : '') +
    '<p class="nota" style="margin:10px 0 0">Confira: o seu caminho bate com este?</p>';
  alvo.hidden = false;
  const botao = document.getElementById('bt-' + cod + '-' + num);
  botao.textContent = 'Resolução aberta';
  botao.disabled = true;
  botao.dataset.aberto = '1';
  botao.className = 'btn btn-sec';
  const p = progresso()[cod] || {};
  const respostas = Object.assign({}, p.respostas);
  respostas[num] = minha;
  salvar(cod, {exercicios:true, respostas:respostas});
}

function tocar(id){
  const alvo = $('#video');
  alvo.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id +
    '?rel=0&autoplay=1" allow="accelerometer;autoplay;encrypted-media;picture-in-picture" ' +
    'allowfullscreen></iframe>';
  alvo.onclick = null;
  alvo.scrollIntoView({behavior:'smooth', block:'center'});
}

/* ---------------------------------------------------------------- quiz */
function telaQuiz(cod){
  const reg = APP.porCodigo[cod];
  const c = reg.c;
  if (!c.questoes.length)
    return moldura({voltar:'#/c/' + cod, titulo:'Quiz', aba:'trilha',
      corpo:'<div class="vazio">Esta aula ainda não tem questões de múltipla escolha.</div>'});
  APP.quiz = {chave:cod, voltar:'#/c/' + cod, titulo:c.titulo, vol:reg.vol,
              i:0, acertos:0, respostas:[], questoes:c.questoes};
  desenharQuestao();
}

function telaSimulado(num){
  const v = APP.volumes[num];
  const qs = (v.simulado_do_volume || {}).questoes || [];
  if (!qs.length) return telaVolume(num);
  APP.quiz = {chave:'SIM-' + num, voltar:'#/v/' + num,
              titulo:'Simulado — Volume ' + num, vol:num,
              i:0, acertos:0, respostas:[], questoes:qs};
  desenharQuestao();
}

function telaSimuladoFinal(){
  const sf = APP.simuladoFinal;
  if (!sf) return telaTrilha();
  const r = progresso()['SIM-FINAL'] || {};
  moldura({voltar:'#/', titulo:sf.titulo, migalha:'Matemática · 9º ano', aba:'trilha',
    corpo:'<div class="objetivo"><b>' + esc(sf.subtitulo) + '</b></div>' +
      '<div class="caixa obs"><b class="rotulo">ANTES DE COMEÇAR</b>' +
      sf.instrucoes.map(i => '<p>' + inline(i) + '</p>').join('') + '</div>' +
      (r.quiz_pct != null ? '<p class="nota">Seu melhor resultado até agora: <b>' +
        r.quiz_pct + '%</b></p>' : '') +
      '<button class="btn btn-principal" onclick="iniciarFinal()">Começar o simulado</button>' +
      '<a class="btn btn-sec" href="simulado-final.pdf" download>' +
      '⬇ Baixar o caderno de provas em PDF</a>'});
}

function iniciarFinal(){
  const sf = APP.simuladoFinal;
  APP.quiz = {chave:'SIM-FINAL', voltar:'#/final', titulo:sf.titulo, vol:null,
              i:0, acertos:0, respostas:[], questoes:sf.questoes};
  desenharQuestao();
}

function desenharQuestao(){
  const q = APP.quiz, questao = q.questoes[q.i];
  const alts = questao.alternativas.map((a, k) =>
    '<button class="alt" id="alt' + k + '" onclick="responder(' + k + ')">' +
    '<span class="letra">' + a.letra + ')</span><span>' + inline(a.texto_md) +
    '</span></button>').join('');
  moldura({voltar:q.voltar, migalha:q.titulo,
    titulo:'Questão ' + (q.i + 1) + ' de ' + q.questoes.length,
    corpo:'<div class="barra" style="margin-bottom:14px"><i style="width:' +
      (100*q.i/q.questoes.length) + '%"></i></div><div class="enunciado">' +
      mdHtml(questao.enunciado_md) + '</div>' + alts + '<div id="feedback"></div>',
    aba:'trilha'});
}

function responder(k){
  const q = APP.quiz, questao = q.questoes[q.i];
  const certa = questao.alternativas.findIndex(a => a.correta);
  const acertou = k === certa;
  if (acertou) q.acertos++;
  q.respostas.push({numero:questao.numero, acertou:acertou});
  questao.alternativas.forEach((a, n) => {
    const b = document.getElementById('alt' + n);
    b.disabled = true;
    if (n === certa) b.classList.add('certa');
    else if (n === k) b.classList.add('errada');
  });
  $('#feedback').innerHTML =
    '<div class="explica ' + (acertou ? 'ok' : 'nao') + '"><b>' +
    (acertou ? '✓ Isso mesmo!' : '✗ Não é essa. Veja onde o raciocínio muda:') + '</b>' +
    '<div class="rot" style="margin-top:10px">Resolução passo a passo</div>' +
    resolucaoHtml(questao) +
    (questao.resposta_md ? '<div class="resposta">' + inline(questao.resposta_md) + '</div>' : '') +
    '</div><button class="btn btn-principal" onclick="proxima()">' +
    (q.i + 1 < q.questoes.length ? 'Próxima questão' : 'Ver resultado') + '</button>';
  $('#feedback').scrollIntoView({behavior:'smooth', block:'nearest'});
}

function proxima(){
  const q = APP.quiz;
  q.i++;
  if (q.i < q.questoes.length) desenharQuestao(); else telaResultado();
}

function telaResultado(){
  const q = APP.quiz;
  const pct = Math.round(100*q.acertos/q.questoes.length);
  const antes = (progresso()[q.chave] || {}).quiz_pct;
  salvar(q.chave, {quiz_pct: antes != null ? Math.max(antes, pct) : pct,
                   quiz_ultimo:pct, quiz_em:Date.now()});
  const msg = pct === 100 ? 'Gabaritou! Pode seguir em frente.'
            : pct >= 60 ? 'Bom resultado. Reveja o que errou e siga.'
            : 'Vale reler a aula e refazer os exemplos antes de tentar de novo.';
  const err = q.respostas.filter(r => !r.acertou).map(r => r.numero);
  moldura({voltar:q.voltar, migalha:q.titulo, titulo:'Resultado', aba:'trilha',
    corpo:'<div class="placar">' + q.acertos + '/' + q.questoes.length + '</div>' +
      '<p class="centro">' + pct + '% de acerto</p>' +
      (antes != null && pct > antes ? '<p class="centro melhora">melhorou ' + (pct - antes) +
        ' pontos desde a última vez</p>' : '') +
      '<div class="objetivo" style="margin-top:16px">' + msg + '</div>' +
      (err.length ? '<p class="nota">Errou as questões: ' + err.join(', ') + '</p>' : '') +
      '<button class="btn btn-principal" onclick="refazer()">Refazer</button>' +
      '<button class="btn btn-sec" onclick="location.hash=\'' + q.voltar + '\'">Voltar</button>'});
}
function refazer(){
  APP.quiz = Object.assign({}, APP.quiz, {i:0, acertos:0, respostas:[]});
  desenharQuestao();
}

/* ---------------------------------------------------------------- material */
const PDFS = [
  ['apostila-vol1.pdf','Volume 1 — Números','106 páginas'],
  ['apostila-vol2.pdf','Volume 2 — Álgebra','94 páginas'],
  ['apostila-vol3.pdf','Volume 3 — Geometria','82 páginas'],
  ['apostila-vol4.pdf','Volume 4 — Grandezas e Medidas','74 páginas'],
  ['apostila-vol5.pdf','Volume 5 — Probabilidade e Estatística','77 páginas'],
  ['simulado-final.pdf','Simulado Final — Caderno de Provas','40 questões · 28 páginas']
];
function telaMaterial(){
  moldura({voltar:'#/', titulo:'Baixar a apostila', aba:'trilha',
    corpo:'<p class="nota">Todo o conteúdo já está aqui no aplicativo. Estes arquivos servem ' +
      'para imprimir ou estudar longe do celular.</p>' +
      PDFS.map(function(p){
        return '<a class="cartao" href="' + p[0] + '" download><div class="entre"><div>' +
          '<h3>📄 ' + esc(p[1]) + '</h3><p>' + esc(p[2]) + '</p></div>' +
          '<span class="pct">baixar</span></div></a>';
      }).join('') +
      '<h2 class="secao">Ou baixe só uma aula</h2>' +
      '<p class="nota">Cada aula tem o seu próprio PDF, com teoria, exercícios resolvidos, ' +
      'de fixação, questões de simulado e gabarito.</p>' +
      APP.indice.volumes.map(function(v){
        return '<details class="cartao-det"><summary>Volume ' + v.numero + ' — ' +
          esc(v.titulo) + '</summary><div class="conteudo">' +
          v.conteudos.map(function(c){
            return '<a class="linkpdf" href="aula-' + c.codigo_curto + '.pdf" download>' +
              '⬇ <b>' + esc(c.codigo_curto) + '</b> ' + esc(c.titulo) + '</a>';
          }).join('') + '</div></details>';
      }).join('') +
      '<p class="nota">Baixar consome internet. Depois, o arquivo fica salvo no aparelho.</p>'});
}

/* ---------------------------------------------------------------- busca */
const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

function telaBusca(){
  moldura({titulo:'Buscar', aba:'buscar',
    corpo:'<input class="campo" id="q" placeholder="assunto ou código da aula (M9-17)" ' +
      'oninput="buscar(this.value)" autocomplete="off"><div id="resultados">' +
      '<div class="vazio">Digite um assunto — “Bhaskara”, “porcentagem”, “Pitágoras” — ' +
      'ou o código que aparece no topo de cada aula.</div></div>'});
  setTimeout(() => { const e = $('#q'); if (e) e.focus(); }, 60);
}

function buscar(termo){
  const t = norm(termo.trim());
  if (t.length < 2){ $('#resultados').innerHTML = ''; return; }
  const achados = [];
  Object.values(APP.porCodigo).forEach(function(reg){
    const c = reg.c;
    let p = 0, onde = [];
    if (norm(c.codigo_curto).includes(t)) p += 100;
    if (norm(c.titulo).includes(t)){ p += 50; onde.push('título da aula'); }
    if (norm(c.tema || '').includes(t)) p += 30;
    (c.subtopicos || []).forEach(s => {
      if (norm(s.titulo).includes(t)){ p += 20; onde.push(s.titulo); } });
    (c.exemplos || []).forEach(e => {
      if (norm(e.enunciado_md || '').includes(t)) p += 6; });
    if (p) achados.push({c:c, vol:reg.vol, p:p, onde:Array.from(new Set(onde)).slice(0,2)});
  });
  achados.sort((a,b) => b.p - a.p);
  $('#resultados').innerHTML = achados.length
    ? achados.slice(0,20).map(function(a){
        return '<button class="cartao" onclick="location.hash=\'#/c/' + a.c.codigo_curto +
          '\'"><span class="codigo">' + esc(a.c.codigo_curto) + '</span>' +
          '<h3 style="margin-top:6px">' + esc(a.c.titulo) + '</h3><p>Volume ' + a.vol +
          (a.onde.length ? ' · ' + a.onde.map(esc).join(' · ') : '') + '</p></button>';
      }).join('')
    : '<div class="vazio">Nada encontrado para “' + esc(termo) + '”.</div>';
}

/* ---------------------------------------------------------------- progresso */
function telaProgresso(){
  const p = progresso();
  const quizzes = Object.entries(p).filter(e => e[1].quiz_pct != null && !e[0].startsWith('SIM-'));
  const lidas = Object.values(p).filter(x => x.leu).length;
  const media = quizzes.length
    ? Math.round(quizzes.reduce((a,e) => a + e[1].quiz_pct, 0) / quizzes.length) : 0;
  const fracos = quizzes.filter(e => e[1].quiz_pct < 60)
    .sort((a,b) => a[1].quiz_pct - b[1].quiz_pct).slice(0,5);
  moldura({titulo:'Seu progresso', aba:'progresso',
    corpo:'<div class="cartao destaque"><p>DESEMPENHO NOS QUIZZES</p>' +
      '<h3 style="font-size:30px;margin:6px 0">' + media + '%</h3><p>' + quizzes.length +
      ' quizzes · ' + lidas + ' aulas lidas</p></div><h2 class="secao">Por volume</h2>' +
      APP.indice.volumes.map(function(v){
        const pct = pctVolume(v.numero), sim = p['SIM-' + v.numero];
        return '<div class="cartao"><div class="entre"><h3>Volume ' + v.numero + ' — ' +
          esc(v.titulo) + '</h3><span class="pct">' + pct + '%</span></div>' +
          '<div class="barra"><i style="width:' + pct + '%"></i></div>' +
          (sim ? '<p style="margin-top:8px">Simulado: <b>' + sim.quiz_pct + '%</b></p>' : '') +
          '</div>';
      }).join('') +
      (fracos.length ? '<h2 class="secao">Vale reforçar</h2>' + fracos.map(function(e){
        const r = APP.porCodigo[e[0]]; if (!r) return '';
        return '<button class="cartao" onclick="location.hash=\'#/c/' + e[0] + '\'">' +
          '<div class="entre"><div><span class="codigo">' + esc(e[0]) + '</span>' +
          '<h3 style="margin-top:6px">' + esc(r.c.titulo) + '</h3></div>' +
          '<span class="pct" style="color:var(--red)">' + e[1].quiz_pct + '%</span></div></button>';
      }).join('') : '') +
      '<p class="nota">Seus dados ficam neste aparelho. Nada é enviado para fora.</p>' +
      '<details class="cartao-det"><summary>O que tem nesta versão</summary>' +
      '<div class="conteudo"><p><b>' + VERSAO_APP + '</b></p>' +
      ['50 aulas com o conteúdo completo da apostila',
       'Figuras e gráficos da apostila (35 imagens)',
       'Frações escritas com traço horizontal',
       'Abas: Aula · Resolvidos · Fixação · Simulado',
       'Fixação com campo de resposta antes da resolução',
       'Simulado de cada volume (20 questões)',
       'Simulado Final (40 questões)',
       'Tira-dúvidas que busca dentro da apostila',
       'Download: volumes, aulas avulsas e caderno de provas'
      ].map(i => '<p>✓ ' + i + '</p>').join('') + '</div></details>'});
}

/* ---------------------------------------------------------------- tira-dúvidas
   Não é uma IA: é uma busca dentro da própria apostila, que já está inteira
   no aparelho. Devolve o trecho que explica o assunto, o exemplo resolvido
   correspondente e o caminho para a aula. Funciona sem internet. */
function telaTutor(){
  moldura({titulo:'Tira-dúvidas', aba:'tutor',
    corpo:'<p class="nota">Digite a sua dúvida com as suas palavras — ' +
      '“como acha o delta”, “o que é fração geratriz”, “fórmula da área do trapézio”. ' +
      'Eu procuro a explicação dentro da sua apostila.</p>' +
      '<input class="campo" id="d" placeholder="qual é a sua dúvida?" ' +
      'oninput="tirarDuvida(this.value)" autocomplete="off">' +
      '<div id="respostas"></div>'});
  setTimeout(() => { const e = $('#d'); if (e) e.focus(); }, 60);
}

/* O aluno não usa a palavra da apostila. Ele diz "delta", não "discriminante". */
const SINONIMOS = {
  delta:['discriminante','bhaskara','2 grau'], bhaskara:['discriminante','2 grau'],
  raiz:['radiciacao','radical'], raizes:['equacao','bhaskara'],
  parabola:['quadratica','vertice'], vertice:['quadratica','parabola'],
  dizima:['geratriz','periodica'], mmc:['fracoes','denominador'],
  pi:['circunferencia','circulo'], pitagoras:['hipotenusa','cateto'],
  media:['aritmetica','ponderada'], moda:['mediana','frequencia'],
  chance:['probabilidade'], sorteio:['probabilidade','amostral'],
  desconto:['porcentagem'], aumento:['porcentagem'], juro:['juros'],
  volume:['prisma','cilindro'], area:['figuras','circulo'],
  angulo:['angulos'], grafico:['graficos'], conta:['operacoes'],
  formula:['formulas'], porcento:['porcentagem'], regra:['tres','proporcao']
};

const IGNORAR = new Set(['como','que','qual','quais','onde','para','pra','fazer','faz',
  'isso','uma','uns','dos','das','com','sem','por','the','you','tem','ter','sobre',
  'mais','menos','entao','então','acho','quero','saber','entendi','explica','explicar']);

function tirarDuvida(texto){
  const alvo = $('#respostas');
  let palavras = norm(texto).split(/[^a-z0-9]+/)
    .filter(p => p.length > 2 && !IGNORAR.has(p));
  palavras.slice().forEach(w => {
    if (SINONIMOS[w]) palavras = palavras.concat(SINONIMOS[w]);
  });
  palavras = Array.from(new Set(palavras));
  if (!palavras.length){ alvo.innerHTML = ''; return; }

  const achados = [];
  Object.values(APP.porCodigo).forEach(function(reg){
    const c = reg.c;
    (c.subtopicos || []).forEach(function(sub){
      const txt = (sub.texto_md || []).join(' ');
      const alvoTexto = norm(sub.titulo + ' ' + txt);
      let p = 0;
      palavras.forEach(w => {
        if (norm(sub.titulo).includes(w)) p += 8;
        if (alvoTexto.includes(w)) p += 3;
      });
      if (norm(c.titulo).includes(palavras[0])) p += 4;
      if (p >= 5) achados.push({c:c, vol:reg.vol, sub:sub, p:p, txt:txt});
    });
  });
  achados.sort((a,b) => b.p - a.p);

  if (!achados.length){
    alvo.innerHTML = '<div class="vazio">Não achei esse assunto na apostila.<br>' +
      'Tente com outras palavras, ou procure pelo nome do conteúdo — ' +
      '“Bhaskara”, “porcentagem”, “Pitágoras”.</div>';
    return;
  }
  alvo.innerHTML = achados.slice(0,4).map(function(a){
    const trecho = a.txt.length > 460 ? a.txt.slice(0,460) + '…' : a.txt;
    const ex = (a.c.exemplos || [])[0];
    return '<div class="cartao"><span class="codigo">' + esc(a.c.codigo_curto) + '</span>' +
      '<h3 style="margin:8px 0 4px">' + esc(a.sub.titulo) + '</h3>' +
      '<p style="margin-bottom:10px">' + esc(a.c.titulo) + ' · Volume ' + a.vol + '</p>' +
      '<div class="texto">' + mdHtml(trecho) + '</div>' +
      '<button class="btn btn-principal" onclick="location.hash=\'#/c/' +
        a.c.codigo_curto + '\'">Abrir a aula completa</button>' +
      (ex ? '<button class="btn btn-sec" onclick="location.hash=\'#/c/' +
        a.c.codigo_curto + '/resolvidos\'">Ver um exercício resolvido</button>' : '') +
      '</div>';
  }).join('');
}

window.addEventListener('hashchange', rota);
window.addEventListener('online',  () => $('#offline').hidden = true);
window.addEventListener('offline', () => $('#offline').hidden = false);

(async function(){
  try{ await carregar(); }
  catch(e){
    $('#main').innerHTML = '<div class="vazio">Não conseguimos carregar o conteúdo.<br><br>' +
      '<button class="btn btn-sec" onclick="location.reload()">Tentar de novo</button></div>';
    return;
  }
  $('#offline').hidden = navigator.onLine;
  rota();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
