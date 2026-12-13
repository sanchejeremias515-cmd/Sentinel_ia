(() => {
  const form = document.querySelector("#chatForm");
  if (!form) return;
  const input = document.querySelector("#chatInput");
  const messages = document.querySelector("#chatMessages");
  const send = document.querySelector("#chatSend");
  const status = document.querySelector("#chatStatus");
  function bubble(role, content, pending = false) {
    const item = document.createElement("article");
    item.className = "chat-bubble " + role + (pending ? " pending" : "");
    const label = document.createElement("div");
    label.className = "chat-role";
    label.textContent = role === "user" ? "Vos" : "SENTINEL";
    const body = document.createElement("div");
    body.textContent = content;
    item.append(label, body);
    messages.append(item);
    messages.scrollTop = messages.scrollHeight;
    return item;
  }
  async function loadHistory() {
    try {
      const response = await fetch("/api/chat/history", { credentials: "same-origin" });
      if (!response.ok) return;
      const data = await response.json();
      if (data.messages?.length) {
        messages.replaceChildren();
        for (const item of data.messages) bubble(item.role === "assistant" ? "assistant" : "user", item.content);
      }
    } catch {}
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || send.disabled) return;
    bubble("user", message);
    input.value = "";
    send.disabled = true;
    status.textContent = "SENTINEL está pensando…";
    const pending = bubble("assistant", "Estoy preparando la respuesta…", true);
    try {
      const response = await fetch("/api/chat/message", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "No se pudo enviar el mensaje.");
      pending.remove();
      bubble("assistant", data.message.content);
      status.textContent = data.agentsStarted ? "Los cuatro agentes completaron el análisis documental." : "Respuesta recibida de SENTINEL.";
    } catch (error) {
      pending.remove();
      bubble("assistant", "No pude responder: " + error.message);
      status.textContent = "Revisá la conexión de Gemini.";
    } finally {
      send.disabled = false;
      input.focus();
    }
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  loadHistory();
})();