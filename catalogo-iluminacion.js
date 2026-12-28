(function () {
  var SWATCH = {
    "negro microtexturado": "#1a1a1a",
    "blanco microtexturado": "#f2f2f0",
    arena: "#c9b896",
    negro: "#1a1a1a",
    blanco: "#f2f2f0"
  };

  var catalog;
  var catalogRoot;
  var productRoot;
  var cards = [];
  var current;
  var selected = {};
  var qty = 1;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalize(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function swatchColor(label) {
    return SWATCH[normalize(label)] || "#d0d0d0";
  }

  function isColorOption(option) {
    return normalize(option && option.nombre).indexOf("color") !== -1;
  }

  function findVariant(product, selection) {
    var variants = (product && product.variantes) || [];
    for (var i = 0; i < variants.length; i++) {
      var opts = variants[i].opciones || {};
      var ok = true;
      for (var name in selection) {
        if (!Object.prototype.hasOwnProperty.call(selection, name)) continue;
        if (opts[name] !== selection[name]) {
          ok = false;
          break;
        }
      }
      if (ok) return variants[i];
    }
    return variants[0] || null;
  }

  function firstSelection(product) {
    var variant = product && product.variantes && product.variantes[0];
    var selection = {};
    if (!variant) return selection;
    var opts = variant.opciones || {};
    for (var name in opts) {
      if (Object.prototype.hasOwnProperty.call(opts, name)) selection[name] = opts[name];
    }
    return selection;
  }

  function productPath(handle) {
    return "/iluminacion/" + encodeURIComponent(handle) + "/";
  }

  function getHandleFromLocation() {
    var params = new URLSearchParams(window.location.search);
    if (params.get("handle")) return params.get("handle").trim();
    var parts = window.location.pathname.replace(/\/+$/, "").split("/");
    var idx = parts.indexOf("iluminacion");
    if (idx >= 0 && parts[idx + 1] && parts[idx + 1] !== "producto.html") {
      return decodeURIComponent(parts[idx + 1]);
    }
    return "";
  }

  function luminarias() {
    return ((catalog && catalog.productos) || []).filter(function (prod) {
      return prod.grupo === "iluminacion";
    });
  }

  function imageFor(product, selection) {
    var variant = findVariant(product, selection || {});
    return (variant && variant.imagen) || "";
  }

  function consultUrl(nombre, selection, quantity) {
    var lines = ["Hola! Quiero consultar por " + nombre + "."];
    var options = [];
    for (var name in selection) {
      if (!Object.prototype.hasOwnProperty.call(selection, name)) continue;
      options.push(name + ": " + selection[name]);
    }
    if (options.length) lines.push(options.join("\n"));
    lines.push("Cantidad: " + quantity);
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

  function qtyControlsHtml(quantity) {
    return (
      '<button type="button" class="juegoQtyBtn" data-qty="-1" aria-label="Restar"' +
      (quantity <= 1 ? " disabled" : "") +
      ">−</button>" +
      '<span class="juegoQtyValue">' +
      quantity +
      "</span>" +
      '<button type="button" class="juegoQtyBtn" data-qty="1" aria-label="Sumar">+</button>'
    );
  }

  function optionsHtml(product, selection, compact) {
    var options = product.opciones || [];
    if (!options.length) return "";
    if (options.length === 1 && (options[0].valores || []).length <= 1) return "";
    var html = "";
    var swatchClass = compact ? "juegoSwatch juegoSwatch--sm" : "juegoSwatch";
    var chipClass = compact ? "iluChip iluChip--sm" : "iluChip";
    for (var i = 0; i < options.length; i++) {
      var option = options[i];
      var current = selection[option.nombre] || "";
      html += '<div class="juegoBuyOption' + (compact ? " juegoBuyOption--sm" : "") + '">';
      html +=
        '<p class="juegoBuyLabel">' +
        escapeHtml(option.nombre) +
        ": <strong>" +
        escapeHtml(current) +
        "</strong></p>";
      html += '<div class="juegoBuyChoices" role="listbox" aria-label="' + escapeHtml(option.nombre) + '">';
      var values = option.valores || [];
      for (var j = 0; j < values.length; j++) {
        var value = values[j];
        var on = current === value;
        if (isColorOption(option)) {
          html +=
            '<button type="button" class="' +
            swatchClass +
            (on ? " is-selected" : "") +
            '" data-option="' +
            escapeHtml(option.nombre) +
            '" data-value="' +
            escapeHtml(value) +
            '" style="background:' +
            swatchColor(value) +
            '" aria-label="' +
            escapeHtml(option.nombre) +
            " " +
            escapeHtml(value) +
            '" aria-pressed="' +
            (on ? "true" : "false") +
            '"></button>';
        } else {
          html +=
            '<button type="button" class="' +
            chipClass +
            (on ? " is-active" : "") +
            '" data-option="' +
            escapeHtml(option.nombre) +
            '" data-value="' +
            escapeHtml(value) +
            '" aria-pressed="' +
            (on ? "true" : "false") +
            '">' +
            escapeHtml(value) +
            "</button>";
        }
      }
      html += "</div></div>";
    }
    return html;
  }

  function renderCatalog() {
    if (!catalogRoot) return;
    if (!cards.length) {
      catalogRoot.innerHTML = '<p class="iluStatus">No hay luminarias cargadas en el catálogo.</p>';
      return;
    }
    var html = '<div class="iluGrid">';
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var product = card.product;
      card.quantity = Math.max(1, card.quantity || 1);
      var img = imageFor(product, card.selected);
      html += '<form class="piezaCard" data-ilu-piece="' + i + '">';
      html += '<div class="piezaCardMedia">';
      if (img) {
        html +=
          '<a href="' +
          productPath(product.handle) +
          '"><img src="' +
          escapeHtml(img) +
          '" alt="' +
          escapeHtml(product.nombre) +
          '" width="800" height="600" loading="lazy" decoding="async"></a>';
      }
      html += "</div>";
      html += '<div class="piezaCardBody">';
      html +=
        '<h3><a href="' +
        productPath(product.handle) +
        '">' +
        escapeHtml(product.nombre) +
        "</a></h3>";
      html += '<p class="piezaCardLead">' + escapeHtml(product.textoTarjeta || "") + "</p>";
      html += optionsHtml(product, card.selected, true);
      html += '<div class="piezaCardQty"><span>Cantidad</span><div class="piezaQty">';
      html += qtyControlsHtml(card.quantity);
      html += "</div></div>";
      html += '<button type="submit" class="juegoBuySubmit">Consultar por WhatsApp</button>';
      html += "</div></form>";
    }
    html += "</div>";
    catalogRoot.innerHTML = html;
  }

  function updateSeo(product) {
    if (!product) return;
    document.title = product.nombre + " — Iluminación exterior | Alucraft";
    var meta = document.querySelector('meta[name="description"]');
    var desc = product.descripcion || product.textoTarjeta || product.nombre;
    if (meta) meta.setAttribute("content", String(desc).slice(0, 160));
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute("href", "https://alucraft.com.ar" + productPath(product.handle));
  }

  function renderProduct() {
    if (!productRoot) return;
    if (!current) {
      productRoot.innerHTML =
        '<p class="iluStatus" role="alert">No encontramos este producto. <a href="/iluminacion/">Volver al catálogo</a>.</p>';
      return;
    }
    var img = imageFor(current, selected);
    var html = '<div class="iluProduct">';
    html += '<div class="iluProductMedia">';
    if (img) {
      html +=
        '<img src="' +
        escapeHtml(img) +
        '" alt="' +
        escapeHtml(current.nombre) +
        '" width="1100" height="1100" decoding="async" fetchpriority="high">';
    }
    html += "</div>";
    html += '<form class="iluProductBuy" id="iluBuyForm">';
    html +=
      '<p class="iluBreadcrumb"><a href="/iluminacion/">Iluminación</a> / ' +
      escapeHtml(current.nombre) +
      "</p>";
    html += "<h1>" + escapeHtml(current.nombre) + "</h1>";
    html += optionsHtml(current, selected, false);
    if (current.descripcion) {
      html += '<div class="iluDescription"><p>' + escapeHtml(current.descripcion) + "</p></div>";
    }
    html += '<div class="iluQtyRow"><label for="iluQty">Cantidad</label>';
    html +=
      '<input id="iluQty" name="qty" type="number" min="1" max="99" value="' + qty + '">';
    html += "</div>";
    html += '<button type="submit" class="iluAddBtn">Consultar por WhatsApp</button>';
    html += "</form></div>";
    productRoot.innerHTML = html;
    updateSeo(current);
  }

  function bindCatalog() {
    if (!catalogRoot) return;
    catalogRoot.addEventListener("click", function (event) {
      var form = event.target.closest("[data-ilu-piece]");
      if (!form) return;
      var card = cards[Number(form.getAttribute("data-ilu-piece"))];
      if (!card) return;
      var opt = event.target.closest("[data-option]");
      if (opt) {
        event.preventDefault();
        card.selected[opt.getAttribute("data-option")] = opt.getAttribute("data-value");
        renderCatalog();
        return;
      }
      var qtyBtn = event.target.closest("[data-qty]");
      if (qtyBtn) {
        event.preventDefault();
        card.quantity = Math.max(1, Math.min(99, card.quantity + Number(qtyBtn.getAttribute("data-qty"))));
        renderCatalog();
      }
    });
    catalogRoot.addEventListener("submit", function (event) {
      var form = event.target.closest("[data-ilu-piece]");
      if (!form) return;
      event.preventDefault();
      var card = cards[Number(form.getAttribute("data-ilu-piece"))];
      if (!card) return;
      openConsult(consultUrl(card.product.nombre, card.selected, card.quantity));
    });
  }

  function bindProduct() {
    if (!productRoot) return;
    productRoot.addEventListener("click", function (event) {
      var opt = event.target.closest("[data-option]");
      if (!opt || !current) return;
      selected[opt.getAttribute("data-option")] = opt.getAttribute("data-value");
      renderProduct();
    });
    productRoot.addEventListener("input", function (event) {
      if (event.target && event.target.id === "iluQty") {
        qty = Math.max(1, Math.min(99, parseInt(event.target.value, 10) || 1));
      }
    });
    productRoot.addEventListener("submit", function (event) {
      if (!event.target || event.target.id !== "iluBuyForm") return;
      event.preventDefault();
      if (!current) return;
      var input = document.getElementById("iluQty");
      if (input) qty = Math.max(1, Math.min(99, parseInt(input.value, 10) || 1));
      openConsult(consultUrl(current.nombre, selected, qty));
    });
  }

  function start() {
    catalogRoot = document.getElementById("iluCatalog");
    productRoot = document.getElementById("iluProduct");
    if (!catalogRoot && !productRoot) return;
    var statusRoot = catalogRoot || productRoot;
    statusRoot.innerHTML = '<p class="iluStatus">Cargando catálogo…</p>';
    fetch("/productos.json")
      .then(function (res) {
        if (!res.ok) throw new Error("catalogo " + res.status);
        return res.json();
      })
      .then(function (data) {
        catalog = data;
        if (productRoot) {
          bindProduct();
          var handle = getHandleFromLocation();
          current = luminarias().filter(function (prod) {
            return prod.handle === handle;
          })[0] || null;
          selected = firstSelection(current);
          qty = 1;
          renderProduct();
          return;
        }
        cards = luminarias().map(function (product) {
          return { product: product, selected: firstSelection(product), quantity: 1 };
        });
        bindCatalog();
        renderCatalog();
      })
      .catch(function () {
        statusRoot.innerHTML = '<p class="iluStatus">No se pudo cargar el catálogo.</p>';
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
