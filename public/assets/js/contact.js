// A delegação preserva o formulário depois das transições do Barba.
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches("form[data-contact-form]")) return;

  event.preventDefault();
  event.stopImmediatePropagation();
  if (!form.reportValidity()) return;

  const fields = new FormData(form);
  if (String(fields.get("tel") || "").trim()) return;

  const readField = (name) => String(fields.get(name) || "").trim();
  const subject = `Contato pelo portfólio — ${readField("name")}`;
  const body = [
    `Nome: ${readField("name")}`,
    `E-mail: ${readField("email")}`,
    `Empresa: ${readField("company") || "Não informado"}`,
    `Projeto: ${readField("service")}`,
    "",
    readField("message"),
  ].join("\r\n");

  const status = form.querySelector("[data-contact-status]");
  const draftUrl = `mailto:matheusbsalves@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  status.textContent = "Seu aplicativo de e-mail será aberto com o rascunho. Conclua o envio por lá. Se ele não abrir, escreva para matheusbsalves@gmail.com.";
  window.location.href = draftUrl;
}, true);
