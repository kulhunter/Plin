(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const form = $("bankForm");
  if (!form) return;

  const QR_LIBS = [
    "assets/qrcode.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js",
    "https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js",
    "https://unpkg.com/qrcodejs@1.0.0/qrcode.min.js"
  ];
  let qrPromise = null;
  let currentLink = "";

  function loadQrLibrary() {
    if (window.QRCode) return Promise.resolve(window.QRCode);
    if (qrPromise) return qrPromise;
    qrPromise = new Promise((resolve, reject) => {
      let index = 0;
      const attempt = () => {
        if (window.QRCode) return resolve(window.QRCode);
        if (index >= QR_LIBS.length) return reject(new Error("No se pudo cargar el generador de QR."));
        const script = document.createElement("script");
        script.src = QR_LIBS[index++];
        script.async = true;
        script.onload = () => window.QRCode ? resolve(window.QRCode) : attempt();
        script.onerror = attempt;
        document.head.appendChild(script);
      };
      attempt();
    });
    return qrPromise;
  }

  function encode(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let binary = "";
    bytes.forEach((b) => binary += String.fromCharCode(b));
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decode(value) {
    let base = value.replace(/-/g, "+").replace(/_/g, "/");
    while (base.length % 4) base += "=";
    const binary = atob(base);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function cleanRut(value) {
    return String(value || "").replace(/[^0-9kK]/g, "").toUpperCase();
  }

  function rutCheckDigit(body) {
    let sum = 0;
    let multiplier = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * multiplier;
      multiplier = multiplier === 7 ? 2 : multiplier + 1;
    }
    const result = 11 - (sum % 11);
    return result === 11 ? "0" : result === 10 ? "K" : String(result);
  }

  function isValidRut(value) {
    const raw = cleanRut(value);
    if (raw.length < 2 || raw.length > 9) return false;
    const body = raw.slice(0, -1);
    const dv = raw.slice(-1);
    return /^\d+$/.test(body) && rutCheckDigit(body) === dv;
  }

  function formatRut(value) {
    const raw = cleanRut(value);
    if (raw.length < 2) return value;
    const body = raw.slice(0, -1);
    const dv = raw.slice(-1);
    return body.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "-" + dv;
  }

  function getAutoAccountRule() {
    const bank = $("bank").value;
    const type = $("accountType").value;
    if (bank === "BancoEstado" && type === "CuentaRUT") {
      return { prefix: "", help: "CuentaRUT usa tu RUT sin el dígito verificador. Lo completamos automáticamente." };
    }
    if (bank === "MACH" && type === "Cuenta vista") {
      return { prefix: "7770", help: "MACH prepago: el número se forma con 7770 + tu RUT sin dígito verificador." };
    }
    if (bank === "MACH" && type === "Cuenta corriente") {
      return { prefix: "7779", help: "MACH corriente: el número se forma con 7779 + tu RUT sin dígito verificador." };
    }
    if (bank === "Santander Más Lucas" && type === "Cuenta vista") {
      return { prefix: "56", help: "Más Lucas: el número se forma con 56 + tu RUT sin dígito verificador." };
    }
    return null;
  }

  function updateCuentaRut() {
    const account = $("account");
    const help = $("accountHelp");
    const rule = getAutoAccountRule();
    if (rule) {
      const raw = cleanRut($("rut").value);
      const body = raw.length > 1 ? raw.slice(0, -1) : "";
      account.value = rule.prefix + body;
      account.readOnly = true;
      account.classList.add("autofilled");
      help.textContent = rule.help + " Revisa el dato en la app antes de compartirlo.";
    } else {
      if (account.readOnly) account.value = "";
      account.readOnly = false;
      account.classList.remove("autofilled");
      help.textContent = $("bank").value === "MACH"
        ? "MACH prepago: elige Cuenta vista. MACH corriente: elige Cuenta corriente. No uses el número de tu tarjeta."
        : "Lo encuentras en la app de tu banco, en los datos de tu cuenta. No uses el número de tu tarjeta.";
    }
  }

  function updateConditionalFields() {
    if ($("bank").value === "MACH" && $("accountType").value === "Cuenta prepago") {
      $("accountType").value = "Cuenta vista";
    }
    $("customBankWrap").hidden = $("bank").value !== "Otra institución";
    $("customTypeWrap").hidden = $("accountType").value !== "Otra";
    updateCuentaRut();
  }

  $("bank").addEventListener("change", () => {
    if ($("bank").value === "BancoEstado" && !$("accountType").value) {
      $("accountType").value = "CuentaRUT";
    } else if ($("bank").value !== "BancoEstado" && $("accountType").value === "CuentaRUT") {
      $("accountType").value = "";
    }
    if ($("bank").value === "Santander Más Lucas") {
      $("accountType").value = "Cuenta vista";
    }
    updateConditionalFields();
  });
  $("accountType").addEventListener("change", updateConditionalFields);
  $("rut").addEventListener("input", updateCuentaRut);
  $("rut").addEventListener("blur", () => {
    const raw = cleanRut($("rut").value);
    if (raw.length >= 2) $("rut").value = formatRut(raw);
  });

  function normalizeLabel(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function findOption(select, wanted) {
    const target = normalizeLabel(wanted);
    return Array.from(select.options).find((option) =>
      option.value && normalizeLabel(option.value || option.textContent) === target
    );
  }

  function parsePastedTransfer(raw) {
    const lines = String(raw || "").replace(/\r/g, "").split("\n")
      .map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) return null;

    const data = {};
    const unlabelled = [];
    const labels = {
      titular: "holder", nombredeltitular: "holder", nombre: "holder",
      rut: "rut", banco: "bank", bancoo: "bank", bancoinstitucion: "bank", bancooinstitucion: "bank",
      institucion: "bank", tipodecuenta: "type", tipo: "type",
      numerodecuenta: "account", cuenta: "account", correo: "email",
      correoelectronico: "email", email: "email"
    };

    lines.forEach((line) => {
      const match = line.match(/^([^:：]+)\s*[:：]\s*(.*)$/);
      if (!match) {
        unlabelled.push(line);
        return;
      }
      const key = labels[normalizeLabel(match[1])];
      if (key && match[2]) data[key] = match[2].trim();
      else if (!key) unlabelled.push(line);
    });

    // Mercado Pago shares a plain-text block with name, RUT, institution,
    // account type, account number and email on separate lines.
    if (unlabelled.length) {
      if (!data.holder && unlabelled.length >= 4) data.holder = unlabelled[0];
      const rutIndex = unlabelled.findIndex((line) => /^RUT\s*:/i.test(line));
      if (!data.rut && rutIndex >= 0) data.rut = unlabelled[rutIndex].replace(/^RUT\s*:\s*/i, "");
      if (!data.rut) {
        const candidate = unlabelled.find((line) => /^\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK]$/.test(line));
        if (candidate) data.rut = candidate;
      }
      const knownBanks = Array.from($("bank").options).map((o) => o.value || o.textContent).filter(Boolean);
      const bankLine = unlabelled.find((line) => knownBanks.some((bank) =>
        normalizeLabel(bank) === normalizeLabel(line)
      ));
      if (!data.bank && bankLine) data.bank = bankLine;
      if (!data.type) {
        const typeLine = unlabelled.find((line) => /^(cuenta\s*(vista|corriente|rut|prepago|digital)|cuenta de ahorro|chequera electronica)$/i.test(line));
        if (typeLine) data.type = typeLine;
      }
      if (!data.account) {
        const accountLine = unlabelled.find((line) => /^\d{6,20}$/.test(line));
        if (accountLine) data.account = accountLine;
      }
      if (!data.email) {
        const emailLine = unlabelled.find((line) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line));
        if (emailLine) data.email = emailLine;
      }
    }

    const recognized = ["holder", "rut", "bank", "type", "account", "email"]
      .filter((key) => data[key]).length;
    return recognized >= 2 ? data : null;
  }

  function applyPastedTransfer(data) {
    if (data.holder) $("holder").value = data.holder;
    if (data.rut) $("rut").value = formatRut(data.rut);

    if (data.bank) {
      const bankOption = findOption($("bank"), data.bank);
      if (bankOption) {
        $("bank").value = bankOption.value || bankOption.textContent;
      } else {
        $("bank").value = "Otra institución";
        $("customBank").value = data.bank;
      }
    }

    if (data.type) {
      const typeOption = findOption($("accountType"), data.type);
      if (typeOption) {
        $("accountType").value = typeOption.value || typeOption.textContent;
      } else {
        $("accountType").value = "Otra";
        $("customType").value = data.type;
      }
    }

    updateConditionalFields();
    if (data.account && !$("account").readOnly) $("account").value = data.account;
    if (data.email) $("email").value = data.email;
    clearError();

    const status = $("pasteStatus");
    if (status) {
      const count = ["holder", "rut", "bank", "type", "account", "email"].filter((key) => data[key]).length;
      status.textContent = "¡Listo! Reconocimos y ordenamos " + count + " datos del texto pegado.";
      status.hidden = false;
    }
  }

  form.addEventListener("paste", (event) => {
    const pasted = event.clipboardData && event.clipboardData.getData("text");
    if (!pasted || !/[\n\r]/.test(pasted)) return;
    const parsed = parsePastedTransfer(pasted);
    if (!parsed) return;
    event.preventDefault();
    applyPastedTransfer(parsed);
  });

  function showError(message) {
    const error = $("formError");
    error.textContent = message;
    error.hidden = false;
  }

  function clearError() {
    $("formError").hidden = true;
    $("formError").textContent = "";
  }

  function getData() {
    const bank = $("bank").value === "Otra institución" ? $("customBank").value.trim() : $("bank").value;
    const type = $("accountType").value === "Otra" ? $("customType").value.trim() : $("accountType").value;
    return {
      v: 2,
      holder: $("holder").value.trim(),
      rut: formatRut($("rut").value),
      bank,
      type,
      account: $("account").value.trim(),
      email: $("email").value.trim()
    };
  }

  function validate(data) {
    if (!data.holder) return "Escribe el nombre del titular.";
    if (!isValidRut(data.rut)) return "Revisa el RUT. Debe incluir un dígito verificador válido.";
    if (!$("bank").value) return "Selecciona un banco o institución.";
    if (!data.bank) return "Escribe el nombre de tu banco o institución.";
    if (!$("accountType").value) return "Selecciona el tipo de cuenta.";
    if (data.type === "CuentaRUT" && $("bank").value !== "BancoEstado") return "La CuentaRUT pertenece a BancoEstado. Selecciona BancoEstado o cambia el tipo de cuenta.";
    if (!data.type) return "Escribe el tipo de cuenta.";
    if (!data.account) return "Escribe el número de cuenta.";
    if (data.email && !$("email").checkValidity()) return "Revisa el formato del correo electrónico.";
    return "";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function showTransfer(data) {
    const rows = [
      ["Titular", data.holder],
      ["RUT", data.rut],
      ["Banco o institución", data.bank],
      ["Tipo de cuenta", data.type],
      ["Número de cuenta", data.account],
      ["Correo", data.email]
    ].filter((row) => row[1]);

    document.body.innerHTML = `
      <main class="transfer-page">
        <section class="transfer-card">
          <a class="transfer-brand" href="./"><img src="assets/plin.svg" width="48" height="48" alt=""><b>plin<span>.</span></b></a>
          <div class="section-kicker">DATOS PARA TRANSFERIR</div>
          <h1>Revisa los datos</h1>
          <p class="lead">Comprueba que el nombre del titular coincida con la persona a quien estás comprando.</p>
          <div class="transfer-fields">
            ${rows.map(([label, value]) => `<div class="field"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`).join("")}
          </div>
          <button class="primary" id="copyTransfer" type="button">Copiar todos los datos</button>
          <p class="form-note" id="copyStatus" role="status">Después abre tu banco, pega los datos y revisa la información antes de confirmar.</p>
          <div class="transfer-warning">⚠️ Plin no recibe ni verifica pagos. Confirma siempre el titular y los datos en tu banco.</div>
          <div class="mini-brand">QR creado gratis en <b>plin.cl</b></div>
        </section>
      </main>`;

    $("copyTransfer").addEventListener("click", async () => {
      const text = rows.map(([label, value]) => label + ": " + value).join("\n");
      const status = $("copyStatus");
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = "¡Datos copiados! Abre tu banco y pégalos.";
      } catch (_) {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        let copied = false;
        try { copied = document.execCommand("copy"); } catch (_) {}
        area.remove();
        status.textContent = copied
          ? "¡Datos copiados! Abre tu banco y pégalos."
          : "No se pudo copiar automáticamente. Mantén presionados los datos para copiarlos.";
      }
    });
  }

  // If the QR contains a transfer, show the recipient details instead of the form.
  if (location.hash.length > 1) {
    try {
      const payload = decode(location.hash.slice(1));
      if (payload && [1, 2].includes(payload.v) && payload.holder && payload.account) {
        showTransfer(payload);
        return;
      }
    } catch (_) {
      // A malformed fragment should never prevent the generator from loading.
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearError();
    const data = getData();
    const error = validate(data);
    if (error) {
      showError(error);
      return;
    }

    const button = $("createBtn");
    button.disabled = true;
    button.textContent = "Preparando tu QR…";
    try {
      const QRCode = await loadQrLibrary();
      const baseUrl = location.origin + location.pathname;
      currentLink = baseUrl + "#" + encode(data);
      $("qrCode").innerHTML = "";
      new QRCode($("qrCode"), {
        text: currentLink,
        width: 280,
        height: 280,
        colorDark: "#101a3a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
      form.hidden = true;
      $("result").hidden = false;
      $("result").scrollIntoView({ behavior: "smooth", block: "center" });
      $("resultStatus").textContent = "Prueba tu QR con otro teléfono antes de imprimirlo.";
    } catch (err) {
      showError("No pudimos cargar el generador de QR. Revisa tu conexión e inténtalo nuevamente.");
    } finally {
      button.disabled = false;
      button.textContent = "Crear mi QR gratis";
    }
  });

  $("editBtn").addEventListener("click", () => {
    $("result").hidden = true;
    form.hidden = false;
    $("generator").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("downloadBtn").addEventListener("click", () => {
    const source = $("qrCode").querySelector("img") || $("qrCode").querySelector("canvas");
    if (!source) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 1160;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 220, 70, 560, 560);
    context.fillStyle = "#101a3a";
    context.textAlign = "center";
    context.font = "700 34px Arial";
    context.fillText("ESCANEA PARA VER LOS DATOS", 500, 710);
    context.fillStyle = "#65708a";
    context.font = "24px Arial";
    context.fillText("Revisa los datos antes de transferir", 500, 760);
    context.fillStyle = "#405cff";
    context.font = "700 22px Arial";
    context.fillText("CREA EL TUYO GRATIS EN PLIN.CL", 500, 1080);
    const link = document.createElement("a");
    link.download = "mi-qr-plin.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  });

  $("printBtn").addEventListener("click", () => {
    if (!currentLink) return;
    window.print();
  });

  $("copyLinkBtn").addEventListener("click", async () => {
    if (!currentLink) return;
    try {
      await navigator.clipboard.writeText(currentLink);
      $("resultStatus").textContent = "¡Enlace copiado! Ya puedes enviarlo por WhatsApp.";
    } catch (_) {
      $("resultStatus").textContent = "Tu navegador no permitió copiar. Usa el botón Compartir enlace.";
    }
  });

  $("shareBtn").addEventListener("click", async () => {
    if (!currentLink) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Mis datos para transferencia", text: "Escanea o abre este enlace para ver mis datos de transferencia.", url: currentLink });
      } catch (error) {
        if (error.name !== "AbortError") $("resultStatus").textContent = "No se pudo compartir desde este dispositivo.";
      }
    } else {
      $("copyLinkBtn").click();
    }
  });

  updateConditionalFields();
})();