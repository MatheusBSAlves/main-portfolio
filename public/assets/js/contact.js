// A delegação mantém o envio depois das transições do Barba.
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches("[data-contact-form]")) return;
  event.preventDefault();
  const button = form.querySelector(".form-btn");
  if (button.disabled || !form.reportValidity()) return;

  const status = form.querySelector("[data-contact-status]");
  const fields = Object.fromEntries(new FormData(form));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  button.disabled = true;
  button.value = "Enviando…";
  status.textContent = "Enviando sua mensagem…";

  try {
    const response = await fetch("/api/contact/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
      mode: "same-origin",
      credentials: "omit",
      signal: controller.signal,
    });
    if (response.status === 429) {
      status.textContent = "Aguarde um minuto antes de tentar novamente.";
    } else if (response.status === 400 || response.status === 413) {
      status.textContent = "Confira os campos e o endereço de e-mail antes de enviar.";
    } else if (response.ok && (await response.json()).ok === true) {
      form.reset();
      form.querySelectorAll(".not-empty").forEach(field => field.classList.remove("not-empty"));
      status.textContent = "Mensagem enviada. Obrigado pelo contato!";
    } else {
      throw new Error();
    }
  } catch {
    status.textContent = "Não foi possível confirmar o envio. Tente de novo ou escreva para info@theuxdev.uk.";
  } finally {
    clearTimeout(timer);
    button.disabled = false;
    button.value = "Enviar";
  }
}, true);
