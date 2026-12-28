import { handleContact } from "../_lib/contacto.js";

export async function onRequest(context) {
  return handleContact(context);
}
