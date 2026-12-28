(function () {
  /**
   * Catálogo de Iluminación Exterior — Storefront API + carrito global.
   *
   * [SHOPIFY CONFIG] Completar en Admin antes de publicar:
   * 1. Crear una colección (manual o automática) con handle exacto COLLECTION_HANDLE.
   * 2. Publicar la colección y sus productos en el canal del token Storefront
   *    (Headless / Buy Button / canal usado por este sitio).
   * 3. Stock y precios se gestionan en Shopify; este script NO usa la app BOM.
   */
  var COLLECTION_HANDLE = "iluminacion-exterior";
  var STOREFRONT_API = "2024-10";
  var PLACEHOLDER_COUNT = 2;

  /* Fotos provisorias locales por color hasta subir las del country a Shopify */
  var TEMP_IMAGES = {
    "poste-alto": {
      default: "/pagina6/multimedia/poste-alto.webp?v=3",
      arena: "/pagina6/multimedia/poste-alto-arena.webp?v=3",
      "negro microtexturado": "/pagina6/multimedia/poste-alto-negro.webp?v=3",
      "blanco microtexturado": "/pagina6/multimedia/poste-alto-blanco.webp?v=3"
    },
    "poste-bajo": {
      default: "/pagina6/multimedia/poste-bajo.webp?v=6",
      arena: "/pagina6/multimedia/poste-bajo-arena.webp?v=6",
      "negro microtexturado": "/pagina6/multimedia/poste-bajo-negro.webp?v=6",
      "blanco microtexturado": "/pagina6/multimedia/poste-bajo-blanco.webp?v=6"
    }
  };
  var LEADS = {
    "poste-alto":
      "Poste de iluminación exterior. Ideal para caminos, jardines y accesos.",
    "poste-bajo":
      "Poste de iluminación exterior de menor altura. Ideal para bordes, jardines y accesos."
  };
  var SWATCH = {
    "negro microtexturado": "#1a1a1a",
    "blanco microtexturado": "#f2f2f0",
    arena: "#c9b896",
    "gris oscuro": "#4a4a4a",
    beige: "#e6d5bc",
    tostado: "#8a5a32",
    "gris claro": "#c8c8c8",
    negro: "#1a1a1a",
    blanco: "#f2f2f0"
  };

  var catalogRoot;
  var productRoot;
  var pageMode = "catalog";
  var cardModels = [];
  var catalogBound = false;
  var currentProduct = null;
  var selected = {};
  var qty = 1;
  var adding = false;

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
    var name = normalize(option && option.name);
    return name === "color" || name === "colour" || name.indexOf("color") !== -1;
  }

  function formatARS(amount) {
    var n = Number(amount);
    if (!isFinite(n)) return "—";
    try {
      return new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
        maximumFractionDigits: 0
      }).format(n);
    } catch (err) {
      return "$ " + Math.round(n).toLocaleString("es-AR");
    }
  }

  function sizedImage(url, width) {
    if (!url) return "";
    width = width || 800;
    if (url.indexOf("shopify") === -1) return url;
    try {
      var parsed = new URL(url, window.location.href);
      parsed.searchParams.set("width", String(width));
      return parsed.toString();
    } catch (err) {
      return url;
    }
  }

  function getCart(ui) {
    if (ui && ui.components && ui.components.cart && ui.components.cart[0]) {
      return ui.components.cart[0];
    }
    return null;
  }

  function storefrontQuery(client, query, variables) {
    var config = client && client.config;
    var domain =
      (config && (config.domain || config.apiHost)) || "v4apub-im.myshopify.com";
    var token =
      (config && config.storefrontAccessToken) || "e7abe6f448d4477a4827e9884e0cf515";
    domain = String(domain).replace(/^https?:\/\//, "");
    return fetch("https://" + domain + "/api/" + STOREFRONT_API + "/graphql.json", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": token
      },
      body: JSON.stringify({ query: query, variables: variables || {} })
    })
      .then(function (res) {
        if (!res.ok) throw new Error("storefront " + res.status);
        return res.json();
      })
      .then(function (payload) {
        var errors = payload.errors || [];
        var fatal = errors.filter(function (err) {
          var code = err.extensions && err.extensions.code;
          var msg = String(err.message || "");
          return (
            code !== "ACCESS_DENIED" &&
            msg.indexOf("quantityAvailable") === -1 &&
            msg.indexOf("unauthenticated_read_product_inventory") === -1
          );
        });
        if (fatal.length) {
          throw new Error(fatal[0].message || "storefront error");
        }
        return payload.data;
      });
  }

  function mapVariant(node) {
    if (!node) return null;
    return {
      id: node.id,
      title: node.title,
      availableForSale: node.availableForSale !== false,
      quantityAvailable:
        typeof node.quantityAvailable === "number" ? node.quantityAvailable : null,
      price: node.price && node.price.amount != null ? Number(node.price.amount) : null,
      image: node.image && node.image.url ? node.image.url : "",
      selectedOptions: node.selectedOptions || []
    };
  }

  function mapProduct(node) {
    if (!node) return null;
    var variants = ((node.variants && node.variants.nodes) || []).map(mapVariant);
    var images = ((node.images && node.images.nodes) || []).map(function (img) {
      return img && img.url ? img.url : "";
    }).filter(Boolean);
    return {
      id: node.id,
      handle: node.handle,
      title: node.title || "",
      descriptionHtml: node.descriptionHtml || "",
      description: node.description || "",
      availableForSale: node.availableForSale !== false,
      options: node.options || [],
      images: images,
      variants: variants,
      featuredImage:
        (node.featuredImage && node.featuredImage.url) ||
        images[0] ||
        (variants[0] && variants[0].image) ||
        ""
    };
  }

  function isAvailable(variant) {
    if (!variant) return false;
    if (typeof variant.quantityAvailable === "number" && variant.quantityAvailable <= 0) {
      return false;
    }
    return variant.availableForSale !== false;
  }

  function findVariant(product, selection) {
    if (!product || !product.variants || !product.variants.length) return null;
    var match = product.variants.find(function (variant) {
      var opts = variant.selectedOptions || [];
      for (var i = 0; i < opts.length; i++) {
        if (selection[opts[i].name] !== opts[i].value) return false;
      }
      return true;
    });
    return match || product.variants[0];
  }

  function defaultSelection(product) {
    var selection = {};
    var first = product && product.variants && product.variants[0];
    if (!first) return selection;
    (first.selectedOptions || []).forEach(function (opt) {
      selection[opt.name] = opt.value;
    });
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

  function collectionQuery() {
    return (
      "query CollectionByHandle($handle: String!) {" +
      "  collection(handle: $handle) {" +
      "    id title handle" +
      "    products(first: 50) {" +
      "      nodes {" +
      "        id handle title availableForSale description" +
      "        featuredImage { url }" +
      "        images(first: 4) { nodes { url } }" +
      "        options { name values }" +
      "        variants(first: 50) {" +
      "          nodes {" +
      "            id title availableForSale quantityAvailable" +
      "            price { amount }" +
      "            image { url }" +
      "            selectedOptions { name value }" +
      "          }" +
      "        }" +
      "      }" +
      "    }" +
      "  }" +
      "}"
    );
  }

  function productByHandleQuery() {
    return (
      "query ProductByHandle($handle: String!) {" +
      "  product(handle: $handle) {" +
      "    id handle title availableForSale description descriptionHtml" +
      "    featuredImage { url }" +
      "    images(first: 8) { nodes { url } }" +
      "    options { name values }" +
      "    variants(first: 50) {" +
      "      nodes {" +
      "        id title availableForSale quantityAvailable" +
      "        price { amount }" +
      "        image { url }" +
      "        selectedOptions { name value }" +
      "      }" +
      "    }" +
      "  }" +
      "}"
    );
  }

  function loadCollection(client) {
    return storefrontQuery(client, collectionQuery(), {
      handle: COLLECTION_HANDLE
    }).then(function (data) {
      var collection = data && data.collection;
      if (!collection) {
        return { missing: true, products: [] };
      }
      return {
        missing: false,
        products: ((collection.products && collection.products.nodes) || [])
          .map(mapProduct)
          .filter(Boolean)
      };
    });
  }

  function loadProduct(client, handle) {
    return storefrontQuery(client, productByHandleQuery(), { handle: handle }).then(
      function (data) {
        return mapProduct(data && data.product);
      }
    );
  }

  function stockLabel(variant) {
    if (!variant) return "No disponible";
    if (typeof variant.quantityAvailable === "number") {
      if (variant.quantityAvailable <= 0) return "Sin stock";
      if (variant.quantityAvailable <= 3) {
        return "Quedan " + variant.quantityAvailable;
      }
      return "En stock";
    }
    return isAvailable(variant) ? "En stock" : "Sin stock";
  }

  function productLead(product) {
    if (!product) return "";
    if (LEADS[product.handle]) return LEADS[product.handle];
    if (product.description && product.description.trim()) {
      return product.description.trim().slice(0, 110);
    }
    return "Iluminación exterior Alucraft.";
  }

  function colorFromSelection(selection) {
    if (!selection) return "";
    for (var key in selection) {
      if (!Object.prototype.hasOwnProperty.call(selection, key)) continue;
      if (normalize(key).indexOf("color") !== -1) return selection[key];
    }
    return "";
  }

  function tempImageFor(product, selection) {
    if (!product) return "";
    var byHandle = TEMP_IMAGES[product.handle];
    if (!byHandle) return "";
    if (typeof byHandle === "string") return byHandle;
    var color = normalize(colorFromSelection(selection));
    if (color && byHandle[color]) return byHandle[color];
    return byHandle.default || "";
  }

  function productImage(product, selection, width) {
    if (!product) return "";
    var variant = findVariant(product, selection || {});
    var shop =
      sizedImage(variant && variant.image, width) ||
      sizedImage(product.featuredImage, width) ||
      sizedImage(product.images && product.images[0], width);
    // Si Shopify aún no tiene foto de variante, usamos la provisoria por color.
    if (shop && variant && variant.image) return shop;
    var temp = tempImageFor(product, selection);
    if (temp) return temp;
    return shop || "";
  }

  function qtyControlsHtml(quantity) {
    return (
      '<button type="button" class="juegoQtyBtn" data-qty="-1" aria-label="Restar">−</button>' +
      '<span class="juegoQtyValue">' +
      quantity +
      "</span>" +
      '<button type="button" class="juegoQtyBtn" data-qty="1" aria-label="Sumar">+</button>'
    );
  }

  function optionsHtml(product, selection, compact) {
    if (!product.options || !product.options.length) return "";
    if (product.options.length === 1 && product.options[0].values.length <= 1) {
      return "";
    }
    var html = "";
    var swatchClass = compact ? "juegoSwatch juegoSwatch--sm" : "juegoSwatch";
    var chipClass = compact ? "iluChip iluChip--sm" : "iluChip";
    for (var i = 0; i < product.options.length; i++) {
      var option = product.options[i];
      var current = selection[option.name] || "";
      html +=
        '<div class="juegoBuyOption' +
        (compact ? " juegoBuyOption--sm" : "") +
        '">';
      html +=
        '<p class="juegoBuyLabel">' +
        escapeHtml(option.name) +
        ": <strong>" +
        escapeHtml(current) +
        "</strong></p>";
      html +=
        '<div class="juegoBuyChoices" role="listbox" aria-label="' +
        escapeHtml(option.name) +
        '">';
      for (var j = 0; j < option.values.length; j++) {
        var value = option.values[j];
        var on = current === value;
        if (isColorOption(option)) {
          html +=
            '<button type="button" class="' +
            swatchClass +
            (on ? " is-selected" : "") +
            '" data-option="' +
            escapeHtml(option.name) +
            '" data-value="' +
            escapeHtml(value) +
            '" style="background:' +
            swatchColor(value) +
            '" aria-label="' +
            escapeHtml(option.name) +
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
            escapeHtml(option.name) +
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

  function renderPlaceholders(message) {
    if (!catalogRoot) return;
    var html = "";
    if (message) {
      html += '<p class="iluStatus" role="status">' + escapeHtml(message) + "</p>";
    }
    html += '<div class="iluGrid" aria-label="Catálogo en preparación">';
    for (var i = 0; i < PLACEHOLDER_COUNT; i++) {
      html += '<article class="piezaCard iluCard--placeholder">';
      html += '<div class="piezaCardMedia"><span class="iluMediaPh">Foto pendiente</span></div>';
      html += '<div class="piezaCardBody">';
      html += "<h3>[Nombre pendiente]</h3>";
      html += '<p class="piezaCardLead">Descripción pendiente.</p>';
      html +=
        '<div class="piezaCardPrice"><span>Precio unitario</span><strong>—</strong></div>';
      html += "</div></article>";
    }
    html += "</div>";
    catalogRoot.innerHTML = html;
  }

  function renderCatalog() {
    if (!catalogRoot) return;
    if (!cardModels.length) {
      renderPlaceholders(
        "El catálogo se completa solo cuando haya productos publicados en la colección Shopify «" +
          COLLECTION_HANDLE +
          "». Mientras tanto se muestran placeholders."
      );
      return;
    }

    var html = '<div class="iluGrid">';
    for (var i = 0; i < cardModels.length; i++) {
      var card = cardModels[i];
      var product = card.product;
      var variant = findVariant(product, card.selected);
      card.quantity = Math.max(1, Math.min(99, card.quantity || 1));
      var available = isAvailable(variant);
      var price =
        variant && variant.price != null && Number(variant.price) > 0
          ? formatARS(variant.price)
          : "—";
      var img = productImage(product, card.selected, 800);
      html += '<form class="piezaCard" data-ilu-piece="' + i + '">';
      html += '<div class="piezaCardMedia">';
      if (img) {
        html +=
          '<a href="' +
          productPath(product.handle) +
          '"><img src="' +
          escapeHtml(img) +
          '" alt="' +
          escapeHtml(product.title) +
          '" width="800" height="600" loading="lazy" decoding="async"></a>';
      } else {
        html += '<span class="iluMediaPh">Foto pendiente</span>';
      }
      html += "</div>";
      html += '<div class="piezaCardBody">';
      html +=
        "<h3><a href=\"" +
        productPath(product.handle) +
        '">' +
        escapeHtml(product.title) +
        "</a></h3>";
      html +=
        '<p class="piezaCardLead">' + escapeHtml(productLead(product)) + "</p>";
      html += optionsHtml(product, card.selected, true);
      html +=
        '<div class="piezaCardPrice"><span>Precio unitario</span><strong>' +
        escapeHtml(price) +
        "</strong></div>";
      html += '<div class="piezaCardQty"><span>Cantidad</span>';
      html += '<div class="piezaQty">';
      html += qtyControlsHtml(card.quantity);
      html += "</div></div>";
      html +=
        '<button type="submit" class="juegoBuySubmit"' +
        (available && !card.adding ? "" : " disabled") +
        ">" +
        (card.adding ? "Agregando…" : available ? "Comprar" : "Sin stock") +
        "</button>";
      html += "</div></form>";
    }
    html += "</div>";
    catalogRoot.innerHTML = html;
  }

  function updateSeo(product) {
    if (!product) return;
    document.title = product.title + " — Iluminación exterior | Alucraft";
    var meta = document.querySelector('meta[name="description"]');
    var desc =
      product.description && product.description.trim()
        ? product.description.trim().slice(0, 160)
        : product.title + " de iluminación exterior Alucraft. Compra online.";
    if (meta) meta.setAttribute("content", desc);
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute(
        "href",
        "https://alucraft.com.ar" + productPath(product.handle)
      );
    }
  }

  function renderProduct() {
    if (!productRoot) return;
    if (!currentProduct) {
      productRoot.innerHTML =
        '<p class="iluStatus" role="alert">No encontramos este producto. <a href="/iluminacion/">Volver al catálogo</a>.</p>';
      return;
    }

    var variant = findVariant(currentProduct, selected);
    var available = isAvailable(variant);
    var price =
      variant && variant.price != null && Number(variant.price) > 0
        ? formatARS(variant.price)
        : "—";
    var img = productImage(currentProduct, selected, 1100);
    var html = "";
    html += '<div class="iluProduct">';
    html += '<div class="iluProductMedia">';
    if (img) {
      html +=
        '<img src="' +
        escapeHtml(img) +
        '" alt="' +
        escapeHtml(currentProduct.title) +
        '" width="1100" height="1100" decoding="async" fetchpriority="high">';
    } else {
      html +=
        '<div class="iluPlaceholderBlock"><span>Foto pendiente</span><p>[PLACEHOLDER] Imagen del producto</p></div>';
    }
    html += "</div>";
    html += '<form class="iluProductBuy" id="iluBuyForm">';
    html +=
      '<p class="iluBreadcrumb"><a href="/iluminacion/">Iluminación</a> / ' +
      escapeHtml(currentProduct.title) +
      "</p>";
    html += "<h1>" + escapeHtml(currentProduct.title) + "</h1>";
    html += '<p class="iluProductPrice">' + escapeHtml(price) + "</p>";
    html +=
      '<p class="iluStock' +
      (available ? " is-ok" : " is-out") +
      '">' +
      escapeHtml(stockLabel(variant)) +
      "</p>";
    html += optionsHtml(currentProduct, selected, false);
    if (currentProduct.descriptionHtml) {
      html +=
        '<div class="iluDescription">' + currentProduct.descriptionHtml + "</div>";
    } else if (currentProduct.description) {
      html +=
        '<div class="iluDescription"><p>' +
        escapeHtml(currentProduct.description) +
        "</p></div>";
    } else {
      html +=
        '<div class="iluDescription"><p>[PLACEHOLDER] Descripción y especificaciones técnicas pendientes.</p></div>';
    }
    html += '<div class="iluQtyRow">';
    html += "<label for=\"iluQty\">Cantidad</label>";
    html +=
      '<input id="iluQty" name="qty" type="number" min="1" max="99" value="' +
      qty +
      '">';
    html += "</div>";
    html +=
      '<button type="submit" class="iluAddBtn"' +
      (available && !adding ? "" : " disabled") +
      ">" +
      (adding ? "Agregando…" : available ? "Agregar al carrito" : "Sin stock") +
      "</button>";
    html += "</form></div>";
    productRoot.innerHTML = html;
    updateSeo(currentProduct);
  }

  function addToCart(variant, quantity, done) {
    var cart = getCart(window.AlucraftShopifyUI);
    if (!cart || typeof cart.addVariantToCart !== "function") {
      done(new Error("cart missing"));
      return;
    }
    Promise.resolve(cart.addVariantToCart(variant, quantity, true))
      .then(function () {
        done();
      })
      .catch(function (err) {
        done(err || new Error("add failed"));
      });
  }

  function bindProductEvents() {
    if (!productRoot) return;
    productRoot.addEventListener("click", function (event) {
      var opt = event.target.closest("[data-option]");
      if (!opt || !currentProduct) return;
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
      if (!currentProduct || adding) return;
      var variant = findVariant(currentProduct, selected);
      if (!isAvailable(variant)) return;
      adding = true;
      renderProduct();
      addToCart(variant, qty, function (err) {
        adding = false;
        renderProduct();
        if (err && typeof console !== "undefined") {
          console.error("Alucraft iluminación: no se pudo agregar al carrito", err);
        }
      });
    });
  }

  function bindCatalogEvents() {
    if (!catalogRoot || catalogBound) return;
    catalogBound = true;
    catalogRoot.addEventListener("click", function (event) {
      var form = event.target.closest("[data-ilu-piece]");
      if (!form) return;
      var card = cardModels[Number(form.getAttribute("data-ilu-piece"))];
      if (!card) return;
      var opt = event.target.closest("[data-option]");
      if (opt) {
        event.preventDefault();
        card.selected[opt.getAttribute("data-option")] =
          opt.getAttribute("data-value");
        renderCatalog();
        return;
      }
      var qtyBtn = event.target.closest("[data-qty]");
      if (qtyBtn) {
        event.preventDefault();
        card.quantity = Math.max(
          1,
          Math.min(99, card.quantity + Number(qtyBtn.getAttribute("data-qty")))
        );
        renderCatalog();
      }
    });
    catalogRoot.addEventListener("submit", function (event) {
      var form = event.target.closest("[data-ilu-piece]");
      if (!form) return;
      event.preventDefault();
      var card = cardModels[Number(form.getAttribute("data-ilu-piece"))];
      if (!card || card.adding) return;
      var variant = findVariant(card.product, card.selected);
      if (!isAvailable(variant)) return;
      card.adding = true;
      renderCatalog();
      addToCart(variant, card.quantity, function (err) {
        card.adding = false;
        renderCatalog();
        if (err && typeof console !== "undefined") {
          console.error("Alucraft iluminación: no se pudo agregar al carrito", err);
        }
      });
    });
  }

  function startCatalog(client) {
    if (!catalogRoot) return;
    catalogRoot.innerHTML = '<p class="iluStatus">Cargando catálogo…</p>';
    loadCollection(client)
      .then(function (result) {
        var list = (result && result.products) || [];
        if (result && result.missing) {
          cardModels = [];
          renderPlaceholders(
            "La colección Shopify «" +
              COLLECTION_HANDLE +
              "» todavía no existe o no está publicada en el canal Storefront. Se muestran placeholders hasta configurarla."
          );
          return;
        }
        cardModels = list.map(function (product) {
          return {
            product: product,
            selected: defaultSelection(product),
            quantity: 1,
            adding: false
          };
        });
        renderCatalog();
      })
      .catch(function (err) {
        if (typeof console !== "undefined") {
          console.error("Alucraft iluminación: colección", err);
        }
        cardModels = [];
        renderPlaceholders(
          "No se pudo cargar la colección «" +
            COLLECTION_HANDLE +
            "». Verificá el handle y que esté publicada en el canal Storefront. Se muestran placeholders."
        );
      });
  }

  function startProduct(client) {
    if (!productRoot) return;
    var handle = getHandleFromLocation();
    if (!handle) {
      productRoot.innerHTML =
        '<p class="iluStatus" role="alert">Falta el producto en la URL. <a href="/iluminacion/">Volver al catálogo</a>.</p>';
      return;
    }
    productRoot.innerHTML = '<p class="iluStatus">Cargando producto…</p>';
    loadProduct(client, handle)
      .then(function (product) {
        currentProduct = product;
        selected = defaultSelection(product);
        qty = 1;
        renderProduct();
      })
      .catch(function (err) {
        if (typeof console !== "undefined") {
          console.error("Alucraft iluminación: producto", err);
        }
        currentProduct = null;
        renderProduct();
      });
  }

  function onReady() {
    var client = window.AlucraftShopifyClient;
    if (!client) return;
    if (pageMode === "product") {
      startProduct(client);
    } else {
      startCatalog(client);
    }
  }

  function boot() {
    catalogRoot = document.getElementById("iluCatalog");
    productRoot = document.getElementById("iluProduct");
    if (productRoot) {
      pageMode = "product";
      bindProductEvents();
    } else if (catalogRoot) {
      pageMode = "catalog";
      bindCatalogEvents();
    } else {
      return;
    }

    function tryStart() {
      if (!window.AlucraftShopifyClient) return;
      document.removeEventListener("alucraft:shopify-ready", tryStart);
      onReady();
    }

    document.addEventListener("alucraft:shopify-ready", tryStart);
    tryStart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
