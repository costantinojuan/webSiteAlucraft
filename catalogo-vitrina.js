(function () {
  var SWATCH = {
    "negro microtexturado": "#1a1a1a",
    arena: "#c9b896",
    "gris oscuro": "#4a4a4a",
    beige: "#e6d5bc",
    tostado: "#8a5a32",
    "gris claro": "#c8c8c8"
  };

  var catalog;
  var juegoRoot;
  var piezasRoot;
  var juego;
  var pieces = [];
  var juegoSelected = {};
  var juegoQty = 1;

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function formatARS(amount) {
    var n = Math.round(Number(amount) || 0);
    return "$ " + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function swatchColor(label) {
    return SWATCH[normalize(label)] || "#d0d0d0";
  }

  function isSwatchOption(option) {
    var name = normalize(option.nombre);
    return name === "color" || name === "almohadones";
  }

  function findVariant(prod, current) {
    var variants = (prod && prod.variantes) || [];
    for (var i = 0; i < variants.length; i++) {
      var opts = variants[i].opciones || {};
      var ok = true;
      for (var name in current) {
        if (!Object.prototype.hasOwnProperty.call(current, name)) continue;
        if (opts[name] !== current[name]) {
          ok = false;
          break;
        }
      }
      if (ok) return variants[i];
    }
    return null;
  }

  function valueExists(prod, optionName, value, current) {
    var options = (prod && prod.opciones) || [];
    var optionIndex = -1;
    for (var o = 0; o < options.length; o++) {
      if (options[o].nombre === optionName) {
        optionIndex = o;
        break;
      }
    }
    var variants = (prod && prod.variantes) || [];
    for (var i = 0; i < variants.length; i++) {
      var opts = variants[i].opciones || {};
      if (opts[optionName] !== value) continue;
      var match = true;
      for (var p = 0; p < optionIndex; p++) {
        var prevName = options[p].nombre;
        if (current[prevName] && opts[prevName] !== current[prevName]) {
          match = false;
          break;
        }
      }
      if (match) return true;
    }
    return false;
  }

  function firstSelection(prod) {
    var variant = prod && prod.variantes && prod.variantes[0];
    var selected = {};
    if (!variant) return selected;
    var opts = variant.opciones || {};
    for (var name in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, name)) selected[name] = opts[name];
    }
    return selected;
  }

  function reconcileSelection(prod, selected, changedName, value) {
    selected[changedName] = value;
    var options = prod.opciones || [];
    for (var i = 0; i < options.length; i++) {
      var name = options[i].nombre;
      if (name === changedName) continue;
      if (valueExists(prod, name, selected[name], selected)) continue;
      var values = options[i].valores || [];
      for (var v = 0; v < values.length; v++) {
        if (valueExists(prod, name, values[v], selected)) {
          selected[name] = values[v];
          break;
        }
      }
    }
    return selected;
  }

  function inclinadaValue(prod) {
    var options = prod.opciones || [];
    for (var i = 0; i < options.length; i++) {
      if (normalize(options[i].nombre) !== "respaldo") continue;
      var values = options[i].valores || [];
      for (var v = 0; v < values.length; v++) {
        if (normalize(values[v]).indexOf("inclin") >= 0) return values[v];
      }
    }
    return "";
  }

  function imageFor(prod, selected) {
    var variant = findVariant(prod, selected);
    var shown = variant;
    var respaldoName = "";
    var options = prod.opciones || [];
    for (var i = 0; i < options.length; i++) {
      if (normalize(options[i].nombre) === "respaldo") respaldoName = options[i].nombre;
    }
    if (respaldoName && normalize(selected[respaldoName]).indexOf("recto") !== -1) {
      var alt = {};
      for (var name in selected) {
        if (Object.prototype.hasOwnProperty.call(selected, name)) alt[name] = selected[name];
      }
      alt[respaldoName] = inclinadaValue(prod);
      shown = findVariant(prod, alt) || variant;
    }
    return (shown && shown.imagen) || (variant && variant.imagen) || "";
  }

  function priceOf(variant, prod) {
    if (variant && typeof variant.precio === "number") return variant.precio;
    if (prod && prod.precioEstado === "confirmado" && typeof prod.precioLista === "number") {
      return prod.precioLista;
    }
    return null;
  }

  function financedOf(variant, prod) {
    if (variant && typeof variant.precioFinanciado === "number") return variant.precioFinanciado;
    if (
      prod &&
      prod.precioEstado === "confirmado" &&
      typeof prod.precioFinanciado === "number"
    ) {
      return prod.precioFinanciado;
    }
    return null;
  }

  function renderHeroPrice() {
    var box = document.getElementById("heroPrice");
    var amountEl = document.getElementById("heroPriceAmount");
    var labelEl = document.getElementById("heroPriceLabel");
    var prefixEl = document.getElementById("heroPricePrefix");
    var noteEl = box && box.querySelector(".heroPriceNote");
    if (!box || !amountEl || !juego) return;
    var prices = [];
    var financed = [];
    var variants = juego.variantes || [];
    for (var i = 0; i < variants.length; i++) {
      if (typeof variants[i].precio === "number" && variants[i].precio > 0) {
        prices.push(variants[i].precio);
        var fin = financedOf(variants[i], juego);
        if (typeof fin === "number" && fin > 0) financed.push(fin);
      }
    }
    if (
      !prices.length &&
      juego.precioEstado === "confirmado" &&
      typeof juego.precioLista === "number" &&
      juego.precioLista > 0
    ) {
      prices.push(juego.precioLista);
    }
    if (!financed.length) {
      var productFinanced = financedOf(null, juego);
      if (typeof productFinanced === "number" && productFinanced > 0) financed.push(productFinanced);
    }
    if (!prices.length) {
      box.hidden = true;
      return;
    }
    var min = Math.min.apply(null, prices);
    var max = Math.max.apply(null, prices);
    if (labelEl) labelEl.textContent = "Contado";
    if (prefixEl) prefixEl.hidden = min === max;
    amountEl.textContent = formatARS(min);
    if (noteEl) {
      if (!financed.length) {
        noteEl.textContent = "";
      } else {
        var finMin = Math.min.apply(null, financed);
        var finMax = Math.max.apply(null, financed);
        noteEl.textContent =
          finMin === finMax
            ? "o " + formatARS(finMin) + " en 6 cuotas"
            : "o desde " + formatARS(finMin) + " en 6 cuotas";
      }
    }
    box.hidden = false;
  }

  function optionsHtml(prod, selected, compact) {
    var options = prod.opciones || [];
    var html = "";
    var swatchClass = compact ? "juegoSwatch juegoSwatch--sm" : "juegoSwatch";
    var chipClass = compact ? "juegoChip juegoChip--sm" : "juegoChip";
    for (var i = 0; i < options.length; i++) {
      var option = options[i];
      var values = option.valores || [];
      html += '<div class="juegoBuyOption' + (compact ? " juegoBuyOption--sm" : "") + '">';
      html +=
        '<p class="juegoBuyLabel">' +
        option.nombre +
        ": <strong>" +
        (selected[option.nombre] || "") +
        "</strong></p>";
      html += '<div class="juegoBuyChoices" role="listbox" aria-label="' + option.nombre + '">';
      for (var v = 0; v < values.length; v++) {
        var label = values[v];
        var on = selected[option.nombre] === label;
        var enabled = valueExists(prod, option.nombre, label, selected);
        var cls = on ? " is-selected" : "";
        if (!enabled) cls += " is-disabled";
        if (isSwatchOption(option)) {
          html +=
            '<button type="button" class="' +
            swatchClass +
            cls +
            '" data-option="' +
            option.nombre +
            '" data-value="' +
            label +
            '" style="background:' +
            swatchColor(label) +
            '" aria-label="' +
            option.nombre +
            " " +
            label +
            '" aria-pressed="' +
            (on ? "true" : "false") +
            '" ' +
            (enabled ? "" : "disabled") +
            "></button>";
        } else {
          html +=
            '<button type="button" class="' +
            chipClass +
            cls +
            '" data-option="' +
            option.nombre +
            '" data-value="' +
            label +
            '" aria-pressed="' +
            (on ? "true" : "false") +
            '" ' +
            (enabled ? "" : "disabled") +
            ">" +
            label +
            "</button>";
        }
      }
      html += "</div></div>";
    }
    return html;
  }

  function qtyControlsHtml(qty) {
    var minusDisabled = qty <= 1 ? " disabled" : "";
    return (
      '<button type="button" class="juegoQtyBtn" data-qty="-1" aria-label="Restar"' +
      minusDisabled +
      ">−</button>" +
      '<span class="juegoQtyValue">' +
      qty +
      "</span>" +
      '<button type="button" class="juegoQtyBtn" data-qty="1" aria-label="Sumar">+</button>'
    );
  }

  function consultUrl(nombre, selected, qty) {
    var lines = ["Hola! Quiero consultar por " + nombre + "."];
    var options = [];
    for (var name in selected) {
      if (!Object.prototype.hasOwnProperty.call(selected, name)) continue;
      options.push(name + ": " + selected[name]);
    }
    if (options.length) lines.push(options.join("\n"));
    lines.push("Cantidad: " + qty);
    var phone = (catalog && catalog.whatsapp) || "5491132122439";
    return "https://wa.me/" + phone + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  function openConsult(url) {
    if (typeof window.gtag_report_conversion === "function") {
      window.gtag_report_conversion(url);
      return;
    }
    window.open(url, "_blank", "noopener");
  }

  function renderJuego() {
    if (!juegoRoot || !juego) return;
    var variant = findVariant(juego, juegoSelected);
    var price = priceOf(variant, juego);
    var img = imageFor(juego, juegoSelected);
    juegoQty = Math.max(1, juegoQty);
    var html = "";
    html += '<div class="juegoBuyMedia">';
    html +=
      '<img src="' +
      img +
      '" alt="' +
      juego.nombre +
      '" width="1100" height="1100" decoding="async" fetchpriority="high">';
    html += "</div>";
    html += '<form class="juegoBuyCard" id="juegoBuyForm">';
    html += '<span class="juegoBuyBadge">' + (juego.badge || "El set completo") + "</span>";
    html += "<h2>" + juego.nombre + "</h2>";
    html += '<p class="juegoBuyLead">' + juego.textoTarjeta + "</p>";
    html += optionsHtml(juego, juegoSelected, false);
    if (price != null) {
      html += '<div class="juegoBuyPriceRow">';
      html += "<span>Precio del juego completo</span>";
      html += "<strong>" + formatARS(price) + "</strong>";
      html += "</div>";
    }
    html += '<div class="juegoBuyQty">';
    html += "<span>Cantidad</span>";
    html += '<div class="juegoQty">' + qtyControlsHtml(juegoQty) + "</div></div>";
    html += '<button type="submit" class="juegoBuySubmit">Consultar por WhatsApp</button>';
    html += "</form>";
    juegoRoot.innerHTML = html;
  }

  function renderPiezas() {
    if (!piezasRoot) return;
    if (!pieces.length) {
      piezasRoot.innerHTML = '<p class="juegoBuyStatus">No se pudieron cargar las piezas.</p>';
      return;
    }
    var html = "";
    for (var i = 0; i < pieces.length; i++) {
      var card = pieces[i];
      var variant = findVariant(card.product, card.selected);
      card.quantity = Math.max(1, card.quantity);
      var price = priceOf(variant, card.product);
      var img = imageFor(card.product, card.selected);
      html += '<form class="piezaCard" data-piece="' + i + '">';
      html +=
        '<div class="piezaCardMedia"><img src="' +
        img +
        '" alt="' +
        card.product.nombre +
        '" width="700" height="525" decoding="async"></div>';
      html += '<div class="piezaCardBody">';
      html += "<h3>" + card.product.nombre + "</h3>";
      html += '<p class="piezaCardLead">' + card.product.textoTarjeta + "</p>";
      html += optionsHtml(card.product, card.selected, true);
      if (price != null) {
        html +=
          '<div class="piezaCardPrice"><span>Precio unitario</span><strong>' +
          formatARS(price) +
          "</strong></div>";
      }
      html += '<div class="piezaCardQty"><span>Cantidad</span>';
      html += '<div class="piezaQty">' + qtyControlsHtml(card.quantity) + "</div></div>";
      html += '<button type="submit" class="juegoBuySubmit">Consultar por WhatsApp</button>';
      html += "</div></form>";
    }
    piezasRoot.innerHTML = html;
  }

  function onJuegoClick(event) {
    var swatch = event.target.closest("[data-option]");
    if (swatch && !swatch.disabled) {
      event.preventDefault();
      reconcileSelection(juego, juegoSelected, swatch.getAttribute("data-option"), swatch.getAttribute("data-value"));
      renderJuego();
      return;
    }
    var qtyBtn = event.target.closest("[data-qty]");
    if (qtyBtn) {
      event.preventDefault();
      juegoQty = Math.max(1, juegoQty + Number(qtyBtn.getAttribute("data-qty")));
      renderJuego();
    }
  }

  function onJuegoSubmit(event) {
    event.preventDefault();
    openConsult(consultUrl(juego.nombre, juegoSelected, juegoQty));
  }

  function onPiezaClick(event) {
    var form = event.target.closest("[data-piece]");
    if (!form) return;
    var card = pieces[Number(form.getAttribute("data-piece"))];
    if (!card) return;
    var swatch = event.target.closest("[data-option]");
    if (swatch && !swatch.disabled) {
      event.preventDefault();
      reconcileSelection(card.product, card.selected, swatch.getAttribute("data-option"), swatch.getAttribute("data-value"));
      renderPiezas();
      return;
    }
    var qtyBtn = event.target.closest("[data-qty]");
    if (qtyBtn) {
      event.preventDefault();
      card.quantity = Math.max(1, card.quantity + Number(qtyBtn.getAttribute("data-qty")));
      renderPiezas();
    }
  }

  function onPiezaSubmit(event) {
    var form = event.target.closest("[data-piece]");
    if (!form) return;
    event.preventDefault();
    var card = pieces[Number(form.getAttribute("data-piece"))];
    if (!card) return;
    openConsult(consultUrl(card.product.nombre, card.selected, card.quantity));
  }

  function mount(data) {
    catalog = data;
    var productos = (data && data.productos) || [];
    juego = null;
    pieces = [];
    for (var i = 0; i < productos.length; i++) {
      var prod = productos[i];
      if (prod.grupo !== "mobiliario") continue;
      if (prod.rol === "set" && !juego) juego = prod;
      else if (prod.rol === "pieza") {
        pieces.push({
          product: prod,
          selected: firstSelection(prod),
          quantity: 1
        });
      }
    }
    if (juegoRoot) {
      if (!juego || !(juego.variantes || []).length) {
        juegoRoot.innerHTML = '<p class="juegoBuyStatus">No se pudo cargar el juego.</p>';
      } else {
        juegoSelected = firstSelection(juego);
        renderJuego();
      }
    }
    if (piezasRoot) renderPiezas();
    renderHeroPrice();
    if (juegoRoot) {
      juegoRoot.addEventListener("click", onJuegoClick);
      juegoRoot.addEventListener("submit", onJuegoSubmit);
    }
    if (piezasRoot) {
      piezasRoot.addEventListener("click", onPiezaClick);
      piezasRoot.addEventListener("submit", onPiezaSubmit);
    }
  }

  function start() {
    juegoRoot = document.getElementById("juegoBuy");
    piezasRoot = document.getElementById("piezasBuy");
    if (!juegoRoot && !piezasRoot && !document.getElementById("heroPrice")) return;
    fetch("/productos.json?v=precios1")
      .then(function (res) {
        if (!res.ok) throw new Error("catalogo " + res.status);
        return res.json();
      })
      .then(mount)
      .catch(function () {
        if (juegoRoot) juegoRoot.innerHTML = '<p class="juegoBuyStatus">No se pudo cargar el juego.</p>';
        if (piezasRoot) piezasRoot.innerHTML = '<p class="juegoBuyStatus">No se pudieron cargar las piezas.</p>';
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
