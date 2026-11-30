// 1. PEGA AQUÍ la dirección de tu Worker
const WORKER_URL = "PEGA_AQUI_LA_DIRECCION_DE_TU_WORKER";

const MAX_IMAGES = 45;
const WAIT_MS = 9 * 60 * 60 * 1000; // 9 horas

const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const messages = document.getElementById("messages");
const history = [];
let image = null;
let busy = false;

// Botón para adjuntar imágenes
userInput.required = false;
const fileInput = document.createElement("input");
fileInput.type = "file";
fileInput.accept = "image/*";
fileInput.hidden = true;
const imageBtn = document.createElement("button");
imageBtn.type = "button";
imageBtn.textContent = "📷";
imageBtn.style.cssText = "background:none;border:none;font-size:26px";
chatForm.prepend(imageBtn);
chatForm.appendChild(fileInput);
imageBtn.onclick = () => fileInput.click();

function addMessage(text, type) {
  const message = document.createElement("div");
  message.className = "message " + type;
  message.style.whiteSpace = "pre-wrap";
  message.textContent = text;
  messages.appendChild(message);
  message.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return message;
}

// Contador de imágenes
function getCounter() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem("imagenes")); } catch (e) {}
  if (!c || Date.now() - c.start >= WAIT_MS) c = { count: 0, start: 0 };
  return c;
}

function countImage() {
  const c = getCounter();
  if (c.count === 0) c.start = Date.now();
  c.count++;
  // Al llegar al tope, las 9 horas empiezan desde ese momento
  if (c.count === MAX_IMAGES) c.start = Date.now();
  localStorage.setItem("imagenes", JSON.stringify(c));
  return MAX_IMAGES - c.count;
}

function limitReached() {
  const c = getCounter();
  if (c.count < MAX_IMAGES) return false;
  const minutes = Math.ceil((c.start + WAIT_MS - Date.now()) / 60000);
  addMessage("Llegaste a " + MAX_IMAGES + " imágenes. Podrás enviar más en " +
    Math.floor(minutes / 60) + " h " + (minutes % 60) + " min. ⏳", "bot");
  return true;
}

// Reduce la imagen para que se envíe rápido
fileInput.onchange = async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file || limitReached()) return;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    image = canvas.toDataURL("image/jpeg", 0.8);
    imageBtn.textContent = "🖼️";
    userInput.placeholder = "Imagen lista. Escribe tu pregunta...";
  } catch (e) {
    addMessage("No pude abrir esa imagen. Prueba con otra.", "bot");
  }
};

// Órdenes
function runOrder(text) {
  const order = text.toLowerCase();
  let url = null;
  if (order === "abre youtube") url = "https://www.youtube.com";
  else if (order === "abre google") url = "https://www.google.com";
  else if (order.startsWith("busca ")) {
    url = "https://www.google.com/search?q=" + encodeURIComponent(text.slice(6));
  }
  if (!url) return false;
  window.open(url, "_blank");
  addMessage("Abriendo... 🌐", "bot");
  return true;
}

chatForm.addEventListener("submit", async function (event) {
  event.preventDefault();
  if (busy) return;

  const text = userInput.value.trim();
  if (!text && !image) return;
  if (image && limitReached()) return;

  const bubble = addMessage(text, "user");
  if (image) {
    const preview = document.createElement("img");
    preview.src = image;
    preview.style.cssText = "display:block;max-width:100%;border-radius:12px";
    bubble.appendChild(preview);
  }
  userInput.value = "";

  if (!image && runOrder(text)) return;

  if (!WORKER_URL.startsWith("https://")) {
    addMessage("Falta poner la dirección del Worker en JavaScript.js", "bot");
    return;
  }

  let clave = localStorage.getItem("clave");
  if (!clave) {
    clave = prompt("Escribe tu CLAVE de SORAYA") || "";
    localStorage.setItem("clave", clave);
  }

  const parts = [{ text: text || "Describe esta imagen." }];
  const sentImage = image;
  if (sentImage) {
    parts.push({ inlineData: { mimeType: "image/jpeg", data: sentImage.split(",")[1] } });
  }
  const turn = { role: "user", parts };
  image = null;
  imageBtn.textContent = "📷";
  userInput.placeholder = "Escribe un mensaje...";

  busy = true;
  const waiting = addMessage("Pensando... 💭", "bot");
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Clave": clave },
      body: JSON.stringify({ history: [...history.slice(-6), turn] })
    });
    if (r.status === 401) localStorage.removeItem("clave");
    const { answer } = await r.json();
    waiting.textContent = answer;
    if (r.ok && !answer.startsWith("Error:")) {
      history.push(turn, { role: "model", parts: [{ text: answer }] });
      if (sentImage) countImage();
    }
  } catch (e) {
    waiting.textContent = "No pude conectarme. Revisa tu internet y la dirección del Worker.";
  }
  busy = false;
});

function quickSend(text) {
  userInput.value = text;
  chatForm.requestSubmit();
}
