import { handleContact } from "./_lib/contacto.js";

// Conserva la URL vieja del formulario. El sitio nuevo publica en /api/contacto.
export async function onRequest(context) {
  return handleContact(context);
}
