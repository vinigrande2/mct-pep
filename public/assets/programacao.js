/*
 * MCT – IFSP Campus Presidente Epitácio
 * Listagens pesquisáveis da programação da SNCT (2025/2026) e das sessões da MC²T (2026).
 * Todo texto vindo dos arquivos JSON é inserido exclusivamente via textContent (nunca innerHTML).
 */
(function (root) {
  "use strict";

  function normalize(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function safeHref(value) {
    var href = String(value == null ? "" : value).trim();
    if (!href) return null;
    if (/^https?:\/\//i.test(href)) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.indexOf("//") === 0) return null;
    return href.replace(/^\/+/, "");
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null && text !== "") node.textContent = text;
    return node;
  }

  function debounce(fn, ms) {
    var t;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  function formatWorkload(minutes) {
    var m = parseInt(minutes, 10);
    if (!isFinite(m) || m <= 0) return "";
    var h = Math.floor(m / 60);
    var r = m % 60;
    if (h && r) return h + "h" + (r < 10 ? "0" + r : r);
    if (h) return h + "h";
    return r + " min";
  }

  function renderState(container, kind, message, onRetry) {
    container.replaceChildren();
    var li = el("li", "state" + (kind === "error" ? " state-error" : ""));
    li.appendChild(el("p", null, message));
    if (onRetry) {
      var btn = el("button", "btn btn-ghost", "Tentar novamente");
      btn.type = "button";
      btn.addEventListener("click", onRetry);
      var p = el("p");
      p.appendChild(btn);
      li.appendChild(p);
    }
    container.appendChild(li);
  }

  /* ======================================================================
   * Módulo 1: Programação SNCT (2025 e 2026)
   * ====================================================================== */
  function initSnct(rootEl) {
    var src = rootEl.getAttribute("data-snct-src");
    var searchEl = document.getElementById("busca-snct");
    var dayEl = document.getElementById("filtro-dia");
    var modEl = document.getElementById("filtro-modalidade");
    var statusEl = document.getElementById("status-snct");
    var listEl = document.getElementById("lista-snct");
    var formEl = searchEl && searchEl.form;
    if (!src || !searchEl || !dayEl || !modEl || !statusEl || !listEl) return;

    var items = [];

    function populateOptions(selectEl, values) {
      while (selectEl.options.length > 1) selectEl.remove(1);
      values.forEach(function (v) {
        selectEl.appendChild(new Option(v.label, v.value));
      });
    }

    function renderActivity(item) {
      var li = el("li", "activity-card");

      var meta = el("div", "activity-meta");
      if (item.modalidade) meta.appendChild(el("span", "badge-cat", item.modalidade));
      var ch = formatWorkload(item.cargaHorariaMin);
      if (ch) meta.appendChild(el("span", "activity-ch", "Carga horária: " + ch));
      li.appendChild(meta);

      li.appendChild(el("h3", null, item.titulo || "Atividade"));

      if (item.horarios && item.horarios.length) {
        var ul = el("ul", "activity-schedules");
        item.horarios.forEach(function (h) {
          var line = (h.dataBr || h.data || "") +
            (h.inicio ? " • " + h.inicio + (h.fim ? "–" + h.fim : "") : "") +
            (h.sala ? " • " + h.sala : "");
          ul.appendChild(el("li", null, line));
        });
        li.appendChild(ul);
      }

      if (item.descricao) {
        li.appendChild(el("p", "activity-desc", item.descricao));
      }

      var details = el("div", "activity-details");
      var hasDetails = false;
      if (item.vagas != null && item.vagas !== "") {
        var pV = el("p");
        pV.style.margin = "0";
        pV.appendChild(el("strong", null, "Vagas: "));
        pV.appendChild(document.createTextNode(String(item.vagas)));
        details.appendChild(pV);
        hasDetails = true;
      }
      if (item.ministrantes && item.ministrantes.length) {
        var pM = el("p");
        pM.style.margin = "0";
        pM.appendChild(el("strong", null, "Ministrantes/Palestrantes: "));
        pM.appendChild(document.createTextNode(item.ministrantes.join(", ")));
        details.appendChild(pM);
        hasDetails = true;
      }
      if (item.responsaveis && item.responsaveis.length) {
        var pR = el("p");
        pR.style.margin = "0";
        pR.appendChild(el("strong", null, "Responsáveis: "));
        pR.appendChild(document.createTextNode(item.responsaveis.join(", ")));
        details.appendChild(pR);
        hasDetails = true;
      }
      if (hasDetails) li.appendChild(details);

      return li;
    }

    function update() {
      var words = normalize(searchEl.value).split(/\s+/).filter(Boolean);
      var day = dayEl.value;
      var mod = modEl.value;

      var result = items.filter(function (item) {
        if (day && item._dias.indexOf(day) === -1) return false;
        if (mod && item.modalidade !== mod) return false;
        return words.every(function (w) { return item._busca.indexOf(w) !== -1; });
      });

      if (!items.length) {
        statusEl.textContent = "Nenhuma atividade cadastrada até o momento.";
        renderState(listEl, "empty", "Ainda não há atividades cadastradas.");
        return;
      }
      if (!result.length) {
        statusEl.textContent = "Nenhuma atividade encontrada.";
        renderState(listEl, "empty", "Nenhuma atividade corresponde aos filtros informados. Tente outro termo ou limpe os filtros.");
        return;
      }

      var frag = document.createDocumentFragment();
      result.forEach(function (item) { frag.appendChild(renderActivity(item)); });
      listEl.replaceChildren(frag);
      statusEl.textContent = result.length === 1
        ? "1 atividade encontrada."
        : result.length + " atividades encontradas (de " + items.length + ").";
    }

    function load() {
      statusEl.textContent = "Carregando programação…";
      listEl.setAttribute("aria-busy", "true");
      fetch(src, { cache: "no-cache", headers: { Accept: "application/json" } })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          var raw = Array.isArray(data) ? data : (data && Array.isArray(data.atividades) ? data.atividades : []);
          var dayMap = {};
          var modSet = {};

          items = raw.map(function (a) {
            var horarios = Array.isArray(a.horarios) ? a.horarios : [];
            var dias = [];
            horarios.forEach(function (h) {
              if (h.data) {
                dias.push(h.data);
                if (!dayMap[h.data]) dayMap[h.data] = h.dataBr || h.data;
              }
            });
            var modalidade = a.modalidade ? String(a.modalidade) : "";
            if (modalidade) modSet[modalidade] = true;

            var ministrantes = Array.isArray(a.ministrantes) ? a.ministrantes : [];
            var responsaveis = Array.isArray(a.responsaveis) ? a.responsaveis : [];
            var salas = horarios.map(function (h) { return h.sala || ""; }).join(" ");

            return {
              id: a.id,
              titulo: a.titulo ? String(a.titulo) : "",
              modalidade: modalidade,
              descricao: a.descricao ? String(a.descricao) : "",
              vagas: a.vagas,
              cargaHorariaMin: a.cargaHorariaMin,
              horarios: horarios,
              ministrantes: ministrantes,
              responsaveis: responsaveis,
              _dias: dias,
              _busca: normalize([
                a.titulo, modalidade, a.descricao, salas,
                ministrantes.join(" "), responsaveis.join(" ")
              ].join(" "))
            };
          });

          var days = Object.keys(dayMap).sort().map(function (k) {
            return { value: k, label: dayMap[k] };
          });
          var mods = Object.keys(modSet).sort(function (a, b) {
            return a.localeCompare(b, "pt-BR");
          }).map(function (m) {
            return { value: m, label: m };
          });

          populateOptions(dayEl, days);
          populateOptions(modEl, mods);
          update();
        })
        .catch(function (err) {
          if (root.console) console.error("[MCT] Falha ao carregar programação SNCT:", err);
          statusEl.textContent = "Não foi possível carregar a programação.";
          renderState(listEl, "error", "Não foi possível carregar as atividades no momento. Verifique sua conexão e tente novamente.", load);
        })
        .then(function () { listEl.removeAttribute("aria-busy"); });
    }

    searchEl.addEventListener("input", debounce(update, 150));
    dayEl.addEventListener("change", update);
    modEl.addEventListener("change", update);
    if (formEl) {
      formEl.addEventListener("submit", function (e) { e.preventDefault(); update(); });
      formEl.addEventListener("reset", function () { setTimeout(update, 0); });
    }
    load();
  }

  /* ======================================================================
   * Módulo 2: Programação MC²T 2026 (sessões e trabalhos)
   * ====================================================================== */
  function initMc2t(rootEl) {
    var src = rootEl.getAttribute("data-mc2t-src");
    var searchEl = document.getElementById("busca-mc2t");
    var sessEl = document.getElementById("filtro-sessao");
    var statusEl = document.getElementById("status-mc2t");
    var listEl = document.getElementById("lista-mc2t");
    var formEl = searchEl && searchEl.form;
    if (!src || !searchEl || !sessEl || !statusEl || !listEl) return;

    var sessoes = [];
    var totalAllPapers = 0;

    function renderSession(s, trabalhos) {
      var li = el("li", "session-card");

      var header = el("div", "session-header");
      header.appendChild(el("h3", null, s.cabecalho || ("Sessão " + s.numero)));

      var meta = el("p", "session-meta");
      if (s.horario) {
        var spH = el("span");
        spH.appendChild(el("strong", null, "Horário: "));
        spH.appendChild(document.createTextNode(s.horario));
        meta.appendChild(spH);
      }
      if (s.mediacao) {
        var spM = el("span");
        spM.appendChild(el("strong", null, "Mediação: "));
        spM.appendChild(document.createTextNode(s.mediacao));
        meta.appendChild(spM);
      }
      var spQ = el("span");
      spQ.appendChild(el("strong", null, "Trabalhos: "));
      spQ.appendChild(document.createTextNode(String(trabalhos.length)));
      meta.appendChild(spQ);

      var href = safeHref(s.link);
      if (href) {
        var spL = el("span");
        var a = el("a", null, "Abrir sala de videoconferência");
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener";
        spL.appendChild(a);
        meta.appendChild(spL);
      }

      header.appendChild(meta);
      li.appendChild(header);

      var wrap = el("div", "table-wrap");
      var table = el("table", "data-table");
      var thead = document.createElement("thead");
      var hr = document.createElement("tr");
      var thH = el("th", "col-hora", "Horário");
      thH.scope = "col";
      var thT = el("th", null, "Título");
      thT.scope = "col";
      var thA = el("th", null, "Autores");
      thA.scope = "col";
      hr.appendChild(thH);
      hr.appendChild(thT);
      hr.appendChild(thA);
      thead.appendChild(hr);
      table.appendChild(thead);

      var tbody = document.createElement("tbody");
      trabalhos.forEach(function (t) {
        var tr = document.createElement("tr");
        tr.appendChild(el("td", "col-hora", t.horario || ""));
        tr.appendChild(el("td", null, t.titulo || ""));
        tr.appendChild(el("td", null, t.autores || ""));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      li.appendChild(wrap);

      return li;
    }

    function update() {
      var words = normalize(searchEl.value).split(/\s+/).filter(Boolean);
      var selected = sessEl.value;

      var matched = [];
      var paperCount = 0;

      sessoes.forEach(function (s) {
        if (selected && String(s.numero) !== selected) return;
        if (!words.length) {
          matched.push({ sessao: s, trabalhos: s.trabalhos });
          paperCount += s.trabalhos.length;
          return;
        }
        var headerMatches = words.every(function (w) { return s._buscaHeader.indexOf(w) !== -1; });
        if (headerMatches) {
          matched.push({ sessao: s, trabalhos: s.trabalhos });
          paperCount += s.trabalhos.length;
          return;
        }
        var papers = s.trabalhos.filter(function (t) {
          return words.every(function (w) { return t._busca.indexOf(w) !== -1; });
        });
        if (papers.length) {
          matched.push({ sessao: s, trabalhos: papers });
          paperCount += papers.length;
        }
      });

      if (!matched.length) {
        statusEl.textContent = "Nenhum trabalho ou sessão encontrado.";
        renderState(listEl, "empty", "Nenhum resultado corresponde aos filtros informados. Tente outro termo ou selecione \"Todas as sessões\".");
        return;
      }

      var frag = document.createDocumentFragment();
      matched.forEach(function (m) {
        frag.appendChild(renderSession(m.sessao, m.trabalhos));
      });
      listEl.replaceChildren(frag);

      var sLabel = matched.length === 1 ? "1 sessão" : matched.length + " sessões";
      var tLabel = paperCount === 1 ? "1 trabalho" : paperCount + " trabalhos";
      statusEl.textContent = sLabel + " e " + tLabel + " exibidos (total: " + totalAllPapers + " trabalhos).";
    }

    function load() {
      statusEl.textContent = "Carregando sessões…";
      listEl.setAttribute("aria-busy", "true");
      fetch(src, { cache: "no-cache", headers: { Accept: "application/json" } })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          var raw = data && Array.isArray(data.sessoes) ? data.sessoes : [];
          totalAllPapers = 0;

          while (sessEl.options.length > 1) sessEl.remove(1);

          sessoes = raw.map(function (s) {
            var trabalhos = (Array.isArray(s.trabalhos) ? s.trabalhos : []).map(function (t) {
              return {
                horario: t.horario || "",
                titulo: t.titulo || "",
                autores: t.autores || "",
                _busca: normalize([s.cabecalho, s.local, s.mediacao, t.horario, t.titulo, t.autores].join(" "))
              };
            });
            totalAllPapers += trabalhos.length;

            var shortLocal = s.local || "";
            if (shortLocal.indexOf("meet.google.com") !== -1) shortLocal = "Videoconferência";
            var optLabel = "Sessão " + s.numero + (shortLocal ? " – " + shortLocal : "") + (s.horario ? " (" + s.horario + ")" : "");
            sessEl.appendChild(new Option(optLabel, String(s.numero)));

            return {
              numero: s.numero,
              cabecalho: s.cabecalho || "",
              local: s.local || "",
              mediacao: s.mediacao || "",
              horario: s.horario || "",
              link: s.link || null,
              trabalhos: trabalhos,
              _buscaHeader: normalize([s.cabecalho, s.local, s.mediacao, s.horario].join(" "))
            };
          });

          update();
        })
        .catch(function (err) {
          if (root.console) console.error("[MCT] Falha ao carregar programação MC²T:", err);
          statusEl.textContent = "Não foi possível carregar as sessões.";
          renderState(listEl, "error", "Não foi possível carregar a programação das apresentações no momento. Verifique sua conexão e tente novamente.", load);
        })
        .then(function () { listEl.removeAttribute("aria-busy"); });
    }

    searchEl.addEventListener("input", debounce(update, 150));
    sessEl.addEventListener("change", update);
    if (formEl) {
      formEl.addEventListener("submit", function (e) { e.preventDefault(); update(); });
      formEl.addEventListener("reset", function () { setTimeout(update, 0); });
    }
    load();
  }

  function init() {
    var snctNodes = document.querySelectorAll("[data-snct-src]");
    for (var i = 0; i < snctNodes.length; i++) initSnct(snctNodes[i]);

    var mc2tNodes = document.querySelectorAll("[data-mc2t-src]");
    for (var j = 0; j < mc2tNodes.length; j++) initMc2t(mc2tNodes[j]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
