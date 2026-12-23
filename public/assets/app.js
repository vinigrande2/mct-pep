/*
 * MCT – IFSP Campus Presidente Epitácio
 * Listagem pesquisável de anais (sem dependências).
 * Todo texto vindo do JSON é inserido via textContent (nunca innerHTML),
 * evitando XSS.
 */
(function (root) {
  "use strict";

  var DATA_URL = "data/anais.json";

  /* ---------- Funções puras (testáveis) ---------- */

  function normalize(value) {
    return String(value == null ? "" : value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  /** Escape de HTML para qualquer uso eventual em string (o render usa textContent). */
  function escapeHTML(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /** Aceita apenas caminhos relativos ou URLs http(s); bloqueia javascript:, data:, etc. */
  function safeHref(value) {
    var href = String(value == null ? "" : value).trim();
    if (!href) return null;
    if (/^https?:\/\//i.test(href)) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.indexOf("//") === 0) return null;
    return href.replace(/^\/+/, "");
  }

  function sanitizeItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    var ano = parseInt(raw.ano, 10);
    if (!isFinite(ano)) return null;
    return {
      ano: ano,
      edicao: raw.edicao == null ? "" : String(raw.edicao),
      tema: raw.tema == null ? "" : String(raw.tema),
      resumo: raw.resumo == null ? "" : String(raw.resumo),
      issn: raw.issn == null ? "" : String(raw.issn),
      arquivo: safeHref(raw.arquivo)
    };
  }

  function prepare(data) {
    var list = Array.isArray(data) ? data : (data && Array.isArray(data.anais) ? data.anais : null);
    if (!list) throw new Error("Formato inválido: esperado um array de anais.");
    return list
      .map(sanitizeItem)
      .filter(Boolean)
      .map(function (item) {
        item._busca = normalize([item.ano, item.edicao, item.tema, item.resumo, item.issn].join(" "));
        return item;
      })
      .sort(function (a, b) {
        return b.ano - a.ano || a.edicao.localeCompare(b.edicao, "pt-BR", { numeric: true });
      });
  }

  function uniqueYears(items) {
    var seen = {};
    var years = [];
    items.forEach(function (i) {
      if (!seen[i.ano]) { seen[i.ano] = true; years.push(i.ano); }
    });
    return years.sort(function (a, b) { return b - a; });
  }

  function filterItems(items, term, year) {
    var words = normalize(term).split(/\s+/).filter(Boolean);
    var y = year ? parseInt(year, 10) : null;
    return items.filter(function (item) {
      if (y && item.ano !== y) return false;
      return words.every(function (w) { return item._busca.indexOf(w) !== -1; });
    });
  }

  var api = {
    normalize: normalize,
    escapeHTML: escapeHTML,
    safeHref: safeHref,
    prepare: prepare,
    uniqueYears: uniqueYears,
    filterItems: filterItems
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof document === "undefined") return;

  /* ---------- DOM ---------- */

  var els = {};
  var allItems = [];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null && text !== "") node.textContent = text;
    return node;
  }

  function setStatus(msg) { els.status.textContent = msg; }

  function renderCard(item) {
    var li = el("li", "anais-card");

    var meta = el("div", "anais-meta");
    meta.appendChild(el("span", "badge-ano", String(item.ano)));
    if (item.edicao) meta.appendChild(el("span", "anais-edicao", item.edicao));
    li.appendChild(meta);

    li.appendChild(el("h3", null, item.tema || ("Anais MCT " + item.ano)));
    if (item.resumo) li.appendChild(el("p", "anais-resumo", item.resumo));
    if (item.issn) li.appendChild(el("p", "anais-issn", "ISSN: " + item.issn));

    if (item.arquivo) {
      var a = el("a", "btn btn-primary", "Abrir PDF");
      a.href = item.arquivo;
      a.target = "_blank";
      a.rel = "noopener";
      a.setAttribute("aria-label", "Abrir PDF dos anais " + item.ano + (item.edicao ? " – " + item.edicao : "") + " (nova aba)");
      li.appendChild(a);
    } else {
      li.appendChild(el("p", "anais-issn", "Arquivo ainda não disponível."));
    }
    return li;
  }

  function renderState(kind, message, withRetry) {
    els.list.replaceChildren();
    var li = el("li", "state" + (kind === "error" ? " state-error" : ""));
    li.appendChild(el("p", null, message));
    if (withRetry) {
      var btn = el("button", "btn btn-ghost", "Tentar novamente");
      btn.type = "button";
      btn.addEventListener("click", load);
      var p = el("p");
      p.appendChild(btn);
      li.appendChild(p);
    }
    els.list.appendChild(li);
  }

  function populateYears(items) {
    var current = els.year.value;
    while (els.year.options.length > 1) els.year.remove(1);
    uniqueYears(items).forEach(function (y) {
      els.year.appendChild(new Option(String(y), String(y)));
    });
    els.year.value = current;
    if (els.year.value !== current) els.year.value = "";
  }

  function syncURL() {
    if (!root.history || !root.history.replaceState) return;
    var params = new URLSearchParams(root.location.search);
    var q = els.search.value.trim();
    q ? params.set("q", q) : params.delete("q");
    els.year.value ? params.set("ano", els.year.value) : params.delete("ano");
    var qs = params.toString();
    root.history.replaceState(null, "", root.location.pathname + (qs ? "?" + qs : "") + root.location.hash);
  }

  function update() {
    var result = filterItems(allItems, els.search.value, els.year.value);
    syncURL();

    if (!allItems.length) {
      setStatus("Nenhuma edição publicada até o momento.");
      renderState("empty", "Ainda não há anais publicados. Volte em breve!");
      return;
    }
    if (!result.length) {
      setStatus("Nenhum resultado encontrado.");
      renderState("empty", "Nenhuma edição corresponde aos filtros informados. Tente outro termo ou selecione \"Todos os anos\".");
      return;
    }

    var frag = document.createDocumentFragment();
    result.forEach(function (item) { frag.appendChild(renderCard(item)); });
    els.list.replaceChildren(frag);
    setStatus(result.length === 1 ? "1 edição encontrada." : result.length + " edições encontradas.");
  }

  function load() {
    setStatus("Carregando anais…");
    els.list.setAttribute("aria-busy", "true");
    fetch(DATA_URL, { cache: "no-cache", headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        allItems = prepare(data);
        populateYears(allItems);
        update();
      })
      .catch(function (err) {
        if (root.console) console.error("[MCT] Falha ao carregar anais:", err);
        setStatus("Não foi possível carregar os anais.");
        renderState("error", "Não foi possível carregar a lista de anais no momento. Verifique sua conexão e tente novamente.", true);
      })
      .then(function () { els.list.removeAttribute("aria-busy"); });
  }

  function debounce(fn, ms) {
    var t;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  function init() {
    els.search = document.getElementById("busca");
    els.year = document.getElementById("filtro-ano");
    els.list = document.getElementById("lista-anais");
    els.status = document.getElementById("status");
    els.form = els.search && els.search.form;
    if (!els.search || !els.year || !els.list || !els.status) return;

    var params = new URLSearchParams(root.location.search);
    els.search.value = params.get("q") || "";
    var anoInicial = params.get("ano") || "";
    if (anoInicial) els.year.appendChild(new Option(anoInicial, anoInicial));
    els.year.value = anoInicial;

    els.search.addEventListener("input", debounce(update, 150));
    els.year.addEventListener("change", update);
    if (els.form) {
      els.form.addEventListener("submit", function (e) { e.preventDefault(); update(); });
      els.form.addEventListener("reset", function () { setTimeout(update, 0); });
    }
    load();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
