const TO_DEFAULT = "Alucraft <craft.aluminio@gmail.com>";
const FROM_DEFAULT = "Alucraft <web@notificaciones.alucraft.com.ar>";
const RESEND_URL = "https://api.resend.com/emails";
const MIN_FILL_SECONDS = 3;
const MAX_FILL_SECONDS = 6 * 60 * 60;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 5;

const hits = new Map();

function redirect(request, path) {
  return Response.redirect(new URL(path, request.url), 303);
}

function fail(request) {
  return redirect(request, "/contacto/?status=error");
}

function clean(value) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function validEmail(value) {
  return value.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For") ||
    "local"
  ).split(",")[0].trim();
}

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

async function readFields(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  }
  const form = await request.formData();
  const fields = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") fields[key] = value;
  }
  return fields;
}

export async function handleContact(context) {
  const { request, env } = context;

  if (request.method !== "POST") {
    return redirect(request, "/contacto/");
  }

  const length = Number(request.headers.get("content-length") || "0");
  if (length > 20000) return fail(request);

  let fields;
  try {
    fields = await readFields(request);
  } catch (error) {
    return fail(request);
  }

  const name = clean(fields.name);
  const telefono = clean(fields.telefono);
  const email = clean(fields.email);
  const message = clean(fields.message);
  const website = clean(fields.website);
  const formStart = Number.parseInt(String(fields.form_start || ""), 10);
  const now = Math.floor(Date.now() / 1000);
  const age = now - formStart;

  if (website !== "" || !Number.isFinite(formStart) || formStart <= 0 || age < MIN_FILL_SECONDS || age > MAX_FILL_SECONDS) {
    return fail(request);
  }

  if (
    name.length < 2 ||
    name.length > 80 ||
    !/^[0-9+()\-\s]{8,20}$/.test(telefono) ||
    !validEmail(email) ||
    message.length < 10 ||
    message.length > 1200
  ) {
    return fail(request);
  }

  if (rateLimited(clientIp(request))) return fail(request);

  const apiKey = String(env.RESEND_API_KEY || "").trim();
  if (!apiKey) return fail(request);

  const to = String(env.CONTACT_TO || TO_DEFAULT).trim() || TO_DEFAULT;
  const from = String(env.CONTACT_FROM || FROM_DEFAULT).trim() || FROM_DEFAULT;
  const endpoint = String(env.RESEND_API_URL || RESEND_URL).trim() || RESEND_URL;

  const safeName = escapeHtml(name);
  const safePhone = escapeHtml(telefono);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br>");

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        "User-Agent": "alucraft-contacto/1.0",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: email,
        subject: "Nuevo mensaje de contacto",
        text:
          "Nuevo mensaje desde el formulario\n\n" +
          "Nombre: " + name + "\n" +
          "Telefono: " + telefono + "\n" +
          "Email: " + email + "\n\n" +
          message,
        html:
          "<h3>Nuevo mensaje desde el formulario</h3>" +
          "<p><strong>Nombre:</strong> " + safeName + "</p>" +
          "<p><strong>Telefono:</strong> " + safePhone + "</p>" +
          "<p><strong>Email:</strong> " + safeEmail + "</p>" +
          "<p><strong>Mensaje:</strong><br>" + safeMessage + "</p>",
      }),
    });
  } catch (error) {
    return fail(request);
  }

  if (!response.ok) return fail(request);
  return redirect(request, "/gracias");
}
