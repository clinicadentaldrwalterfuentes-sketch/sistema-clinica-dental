import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  addDoc,
  deleteDoc,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";


/* =========================================
   CONEXIÓN FIREBASE
========================================= */

const firebaseConfig = {
  apiKey: "AIzaSyCzkFL4i2epiO_oA4bRxhOeBnXh0lk0U6o",
  authDomain: "sistema-dental-walter-fuentes.firebaseapp.com",
  projectId: "sistema-dental-walter-fuentes",
  storageBucket: "sistema-dental-walter-fuentes.firebasestorage.app",
  messagingSenderId: "463929316381",
  appId: "1:463929316381:web:8f1e41a81168f824eae2f4"
};

const appFirebase = initializeApp(firebaseConfig);
const auth = getAuth(appFirebase);
const db = getFirestore(appFirebase);

const $ = id => document.getElementById(id);


/* =========================================
   VARIABLES GLOBALES
========================================= */

let patients = [];
let unsubscribePatients = null;
let currentUser = null;
let migrationChecked = false;
let editingPatientId = null;

const localBackupKey = "wf_patients";


/* =========================================
   FUNCIONES GENERALES
========================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}


function nextId() {
  const highest = patients.reduce((max, p) => {
    const n = Number(String(p.id || "").replace("PAC-", "")) || 0;
    return Math.max(max, n);
  }, 0);

  return "PAC-" + String(highest + 1).padStart(4, "0");
}


function prepareForm() {
  $("patientId").value = nextId();
  $("fecha").value = new Date().toISOString().slice(0, 10);
}


function statusBadge(status) {
  const css = {
    Activo: "status-activo",
    Pendiente: "status-pendiente",
    Finalizado: "status-finalizado"
  };

  return `<span class="status ${css[status] || ""}">${escapeHTML(status)}</span>`;
}


/* =========================================
   MOSTRAR PACIENTES
========================================= */

function render() {

  $("totalPatients").textContent = patients.length;

  $("activePatients").textContent =
    patients.filter(p => p.estado === "Activo").length;

  $("pendingPatients").textContent =
    patients.filter(p => p.estado === "Pendiente").length;

  // Ordenar por fecha: más reciente primero
  const recent = [...patients]
    .sort((a, b) =>
      new Date(b.fecha) - new Date(a.fecha)
    )
    .slice(0, 5);

  $("recentTable").innerHTML = recent.length ? recent.map((p, index) => `

    <tr>
      <td>${index + 1}</td>
      <td>${escapeHTML(p.nombre)} ${escapeHTML(p.apellidos)}</td>
      <td>${escapeHTML(p.telefono)}</td>
      <td>${escapeHTML(p.fecha)}</td>
      <td>${statusBadge(p.estado)}</td>
    </tr>

  `).join("") : `

    <tr>
      <td colspan="5">Todavía no hay pacientes registrados.</td>
    </tr>

  `;

  renderPatients();
}


/* =========================================
   TABLA DE PACIENTES
========================================= */

function renderPatients() {

  const query = $("searchInput").value.toLowerCase();

  const filtered = patients.filter(p =>
    [p.id, p.nombre, p.apellidos, p.dui, p.telefono].some(v =>
      String(v ?? "").toLowerCase().includes(query)
    )
  );

  $("patientTable").innerHTML = filtered.length ? filtered.map(p => `
    <tr>
      <td>${escapeHTML(p.id)}</td>

      <td>
        ${escapeHTML(p.nombre)} ${escapeHTML(p.apellidos)}
      </td>

      <td>${escapeHTML(p.dui)}</td>

      <td>${escapeHTML(p.telefono)}</td>

      <td>${escapeHTML(p.fecha)}</td>

      <td>${escapeHTML(p.medico)}</td>

      <td>${statusBadge(p.estado)}</td>

      <td>
        <button
          type="button"
          class="pdf-btn"
          data-pdf="${escapeHTML(p.id)}">
          ↓ Descargar PDF
        </button>

        <button
          type="button"
          class="delete-btn"
          data-delete="${escapeHTML(p.id)}">
          Eliminar
        </button>

        <button
          type="button"
          class="edit-btn"
          data-edit="${escapeHTML(p.id)}">
          Editar
        </button>
      </td>
    </tr>
  `).join("") : `
    <tr>
      <td colspan="8">No se encontraron pacientes.</td>
    </tr>
  `;

  $("tableCount").textContent =
    `${filtered.length} paciente(s) encontrado(s)`;
}


/* =========================================
   DESCARGAR EXPEDIENTE PDF
========================================= */

function descargarExpedientePDF(idPaciente) {

  const p = patients.find(x => x.id === idPaciente);

  if (!p) {
    return alert("No se encontró el expediente.");
  }

  if (!window.jspdf?.jsPDF) {
    return alert("No se pudo cargar jsPDF. Verifica tu conexión a Internet.");
  }

  const { jsPDF } = window.jspdf;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4"
  });

  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();

  pdf.setFillColor(18, 60, 85);
  pdf.rect(0, 0, ancho, 39, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("CLINICA DENTAL", 15, 16);

  pdf.setFontSize(13);
  pdf.text("DR. WALTER FUENTES", 15, 25);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text("EXPEDIENTE DEL PACIENTE", 15, 33);

  pdf.setDrawColor(197, 164, 92);
  pdf.setLineWidth(1.5);
  pdf.line(15, 43, ancho - 15, 43);

  pdf.setTextColor(18, 60, 85);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("INFORMACION PERSONAL", 15, 55);

  let y = 66;

  function dato(titulo, valor) {

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(65, 86, 106);
    pdf.text(titulo + ":", 15, y);

    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(38, 59, 75);

    const lines = pdf.splitTextToSize(
      String(valor || "No registrado"),
      115
    );

    if (y + lines.length * 5 > alto - 25) {
      pdf.addPage();
      y = 20;
    }

    pdf.text(lines, 70, y);
    y += Math.max(10, lines.length * 5 + 3);
  }

  [
    ["ID del paciente", p.id],
    ["Nombre completo", `${p.nombre} ${p.apellidos}`],
    ["DUI", p.dui],
    ["Telefono", p.telefono],
    ["Direccion", p.direccion],
    ["Ciudad", p.ciudad],
    ["Fecha de registro", p.fecha]
  ].forEach(x => dato(x[0], x[1]));

  if (y > alto - 65) {
    pdf.addPage();
    y = 20;
  } else {
    y += 8;
  }

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(18, 60, 85);
  pdf.text("INFORMACION CLINICA", 15, y);

  y += 12;

  dato("Medico asignado", p.medico);
  dato("Estado", p.estado);
  dato("Procedimientos", p.procedimientos);
  dato("Costos (USD)", p.costos);

  const pages = pdf.internal.getNumberOfPages();

  for (let i = 1; i <= pages; i++) {

    pdf.setPage(i);

    pdf.setDrawColor(197, 164, 92);
    pdf.line(15, alto - 16, ancho - 15, alto - 16);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 135, 150);

    pdf.text(
      "Clinica Dental Dr. Walter Fuentes",
      ancho / 2,
      alto - 10,
      { align: "center" }
    );
  }

  pdf.save(`Expediente_${p.id}.pdf`);
}


/* =========================================
   DESCARGAR LISTADO GENERAL PDF
========================================= */

function descargarListadoPDF() {

  if (!window.jspdf?.jsPDF) {
    return alert("No se pudo cargar la librería PDF.");
  }

  if (!patients.length) {
    return alert("No hay pacientes para descargar.");
  }

  const { jsPDF } = window.jspdf;

  const pdf = new jsPDF("landscape", "mm", "a4");

  pdf.setFillColor(18, 60, 85);
  pdf.rect(0, 0, 297, 35, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);

  pdf.text("CLINICA DENTAL DR. WALTER FUENTES", 15, 16);

  pdf.setFontSize(11);
  pdf.text("LISTADO DE PACIENTES", 15, 26);

  const cols = [
    "ID",
    "Paciente",
    "DUI",
    "Telefono",
    "Fecha",
    "Medico",
    "Estado"
  ];

  const rows = patients.map(p => [
    p.id,
    `${p.nombre} ${p.apellidos}`,
    p.dui || "",
    p.telefono || "",
    p.fecha || "",
    p.medico || "",
    p.estado || ""
  ]);

  let y = 45;

  const widths = [20, 65, 32, 30, 28, 45, 30];

  function header() {

    let x = 10;

    pdf.setFillColor(18, 60, 85);
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);

    cols.forEach((c, i) => {

      pdf.rect(x, y, widths[i], 10, "F");
      pdf.text(c, x + 2, y + 6);

      x += widths[i];
    });

    y += 10;
  }

  header();

  rows.forEach((row, index) => {

    if (y > 185) {
      pdf.addPage();
      y = 15;
      header();
    }

    let x = 10;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(38, 59, 75);

    row.forEach((v, i) => {

      if (index % 2 === 0) {
        pdf.setFillColor(243, 246, 249);
        pdf.rect(x, y, widths[i], 9, "F");
      }

      pdf.text(
        pdf.splitTextToSize(String(v ?? ""), widths[i] - 4).slice(0, 2),
        x + 2,
        y + 5
      );

      pdf.setDrawColor(230, 237, 242);
      pdf.rect(x, y, widths[i], 9);

      x += widths[i];
    });

    y += 9;
  });

  pdf.save("Pacientes_Clinica_Dental.pdf");
}


/* =========================================
   CAMBIAR VISTAS
========================================= */

function showView(view) {

  document.querySelectorAll(".view").forEach(s =>
    s.classList.toggle("hidden", s.id !== view)
  );

  document.querySelectorAll(".nav-link").forEach(b =>
    b.classList.toggle("active", b.dataset.view === view)
  );

  $("sidebar").classList.remove("open");

  if (view === "register" && !editingPatientId) {
    prepareForm();
  }

  if (view === "patients") {
    renderPatients();
  }
}


/* =========================================
   NAVEGACIÓN
========================================= */

document.querySelectorAll("[data-view]").forEach(b =>
  b.addEventListener("click", () => showView(b.dataset.view))
);

document.querySelectorAll("[data-go]").forEach(b =>
  b.addEventListener("click", () => showView(b.dataset.go))
);

$("menuToggle").addEventListener("click", () =>
  $("sidebar").classList.toggle("open")
);

$("searchInput").addEventListener("input", renderPatients);

$("downloadPDF").addEventListener("click", descargarListadoPDF);


/* =========================================
   GUARDAR Y ACTUALIZAR PACIENTES
========================================= */

$("patientForm").addEventListener("submit", async event => {

  event.preventDefault();

  if (!currentUser) {
    return alert("Debes iniciar sesión.");
  }

  const button = $("savePatientButton");

  button.disabled = true;

  button.textContent = editingPatientId
    ? "Actualizando..."
    : "Guardando...";

  const patient = {

    id: $("patientId").value,

    nombre: $("nombre").value.trim(),

    apellidos: $("apellidos").value.trim(),

    dui: $("dui").value.trim(),

    telefono: $("telefono").value.trim(),

    direccion: $("direccion").value.trim(),

    ciudad: $("ciudad").value.trim(),

    fecha: $("fecha").value,

    medico: $("medico").value.trim(),

    procedimientos: $("procedimientos").value.trim(),

    costos: $("costos").value === ""
      ? 0
      : Number($("costos").value),

    estado: $("estado").value
  };

  try {

    if (editingPatientId) {

      const existingPatient = patients.find(
        p => p.id === editingPatientId
      );

      if (!existingPatient) {
        throw new Error("No se encontró el expediente que desea actualizar.");
      }

      await updateDoc(
        doc(db, "pacientes", existingPatient._docId),
        patient
      );

      editingPatientId = null;

      $("patientForm").reset();

      prepareForm();

      showView("patients");

      alert("Paciente actualizado correctamente en la nube.");

    } else {

      await addDoc(collection(db, "pacientes"), {
        ...patient,
        createdAt: new Date().toISOString()
      });

      $("patientForm").reset();

      prepareForm();

      showView("patients");

      alert("Paciente guardado correctamente en la nube.");
    }

  } catch (error) {

    console.error(error);

    alert("No se pudo guardar el paciente. Verifica las reglas de Firestore y tu conexión.");

  } finally {

    button.disabled = false;

    button.textContent = "Guardar paciente";
  }
});


/* =========================================
   LIMPIAR FORMULARIO
========================================= */

$("patientForm").addEventListener("reset", () => {

  editingPatientId = null;

  setTimeout(() => {

    prepareForm();

    $("savePatientButton").textContent = "Guardar paciente";

  }, 0);
});


/* =========================================
   EDITAR, DESCARGAR Y ELIMINAR
========================================= */

$("patientTable").addEventListener("click", async event => {

  // EDITAR PACIENTE
  const edit = event.target.closest("[data-edit]");

  if (edit) {

    editPatient(edit.dataset.edit);

    return;
  }


  // DESCARGAR EXPEDIENTE
  const pdf = event.target.closest("[data-pdf]");

  if (pdf) {

    descargarExpedientePDF(pdf.dataset.pdf);

    return;
  }


  // ELIMINAR PACIENTE
  const del = event.target.closest("[data-delete]");

  if (!del) return;

  const p = patients.find(x => x.id === del.dataset.delete);

  if (!p) return;

  if (!confirm(
    "¿Desea eliminar este registro? Esta acción también lo eliminará de la base de datos compartida."
  )) return;

  try {

    await deleteDoc(doc(db, "pacientes", p._docId));

  } catch (error) {

    console.error(error);

    alert("No se pudo eliminar el registro. Verifica los permisos de Firestore.");
  }
});


/* =========================================
   EXPORTAR CSV
========================================= */

$("exportBtn").addEventListener("click", () => {

  if (!patients.length) {
    return alert("No hay pacientes para exportar.");
  }

  const columns = [
    "ID",
    "Nombre",
    "Apellidos",
    "DUI",
    "Telefono",
    "Direccion",
    "Ciudad",
    "Fecha",
    "Medico",
    "Procedimientos",
    "Costos (USD)",
    "Estado"
  ];

  const keys = [
    "id",
    "nombre",
    "apellidos",
    "dui",
    "telefono",
    "direccion",
    "ciudad",
    "fecha",
    "medico",
    "procedimientos",
    "costos",
    "estado"
  ];

  const quote = v =>
    '"' + String(v ?? "").replace(/"/g, '""') + '"';

  const csv = [
    columns.map(quote).join(","),
    ...patients.map(p => keys.map(k => quote(p[k])).join(","))
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");

  a.href = url;

  a.download = "pacientes_clinica_dental.csv";

  a.click();

  URL.revokeObjectURL(url);
});


/* =========================================
   MIGRACIÓN DE DATOS LOCALES
========================================= */

async function migrateLocalPatientsIfNeeded(remoteDocs) {

  if (migrationChecked) return;

  migrationChecked = true;

  let local = [];

  try {

    local = JSON.parse(
      localStorage.getItem(localBackupKey) || "[]"
    );

  } catch (e) {

    console.warn("No se pudo leer el respaldo local", e);
  }

  if (!Array.isArray(local) || !local.length || remoteDocs.length) {
    return;
  }

  const accepted = confirm(
    `Se encontraron ${local.length} paciente(s) guardados en este navegador y la base de datos en la nube está vacía. ¿Deseas copiarlos ahora a Firebase? Los datos locales no se borrarán.`
  );

  if (!accepted) return;

  try {

    for (const p of local) {

      if (!p?.id) continue;

      await setDoc(
        doc(db, "pacientes", String(p.id)),
        {
          ...p,
          createdAt: p.createdAt || new Date().toISOString()
        },
        { merge: true }
      );
    }

    alert(
      "Migración terminada. Los datos originales siguen guardados en este navegador."
    );

  } catch (error) {

    console.error(error);

    alert(
      "La migración no se completó. No borres los datos locales; revisa las reglas de Firestore."
    );
  }
}


/* =========================================
   ESCUCHAR CAMBIOS DE FIREBASE
========================================= */

function startPatientListener() {

  if (unsubscribePatients) {
    unsubscribePatients();
  }

  unsubscribePatients = onSnapshot(
    collection(db, "pacientes"),

    async snapshot => {

      const docs = snapshot.docs;

      await migrateLocalPatientsIfNeeded(docs);

      patients = docs.map(d => ({
        ...d.data(),
        _docId: d.id
      })).sort((a, b) =>
        String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
      );

      render();

      if (!editingPatientId) {
        prepareForm();
      }
    },

    error => {

      console.error(error);

      alert(
        "No se pudieron cargar los pacientes. Comprueba las reglas de Firestore."
      );
    }
  );
}


/* =========================================
   FUNCIÓN EDITAR PACIENTE
========================================= */

function editPatient(id) {

  const patient = patients.find(p => p.id === id);

  if (!patient) {

    alert("No se encontró el paciente.");

    return;
  }

  editingPatientId = id;

  // INFORMACIÓN PERSONAL

  $("patientId").value = patient.id || "";

  $("nombre").value = patient.nombre || "";

  $("apellidos").value = patient.apellidos || "";

  $("dui").value = patient.dui || "";

  $("telefono").value = patient.telefono || "";

  $("fecha").value = patient.fecha || "";

  $("direccion").value = patient.direccion || "";

  $("ciudad").value = patient.ciudad || "";


  // INFORMACIÓN CLÍNICA

  $("medico").value = patient.medico || "";

  $("estado").value = patient.estado || "Activo";

  $("procedimientos").value = patient.procedimientos || "";

  $("costos").value = patient.costos ?? "";


  // CAMBIAR TEXTO DEL BOTÓN

  $("savePatientButton").textContent = "Actualizar paciente";


  // ABRIR FORMULARIO

  showView("register");
}


/* =========================================
   INICIO DE SESIÓN
========================================= */

$("loginForm").addEventListener("submit", async event => {

  event.preventDefault();

  const btn = $("loginButton");

  const err = $("loginError");

  btn.disabled = true;

  btn.textContent = "Ingresando...";

  err.textContent = "";

  const email = $("loginEmail").value.trim();

  const password = $("loginPassword").value;

  try {

    await signInWithEmailAndPassword(auth, email, password);

  } catch (error) {

    console.error(
      "ERROR FIREBASE:",
      error.code,
      error.message
    );

    const errores = {

      "auth/invalid-email":
        "El correo electrónico no tiene un formato válido.",

      "auth/user-not-found":
        "No existe una cuenta con ese correo.",

      "auth/wrong-password":
        "La contraseña es incorrecta.",

      "auth/invalid-credential":
        "El correo o la contraseña son incorrectos.",

      "auth/too-many-requests":
        "Demasiados intentos. Intenta más tarde.",

      "auth/network-request-failed":
        "No hay conexión con Firebase.",

      "auth/operation-not-allowed":
        "El acceso por correo y contraseña no está habilitado.",

      "auth/user-disabled":
        "Esta cuenta está deshabilitada."
    };

    err.textContent =
      errores[error.code] || "Código de error: " + error.code;

  } finally {

    btn.disabled = false;

    btn.textContent = "Entrar al sistema";
  }
});


/* =========================================
   CERRAR SESIÓN
========================================= */

$("logoutButton").addEventListener("click", async () => {

  try {

    if (unsubscribePatients) {
      unsubscribePatients();
    }

    unsubscribePatients = null;

    await signOut(auth);

  } catch (e) {

    console.error(e);

    alert("No se pudo cerrar la sesión.");
  }
});


/* =========================================
   ESTADO DE AUTENTICACIÓN
========================================= */

onAuthStateChanged(auth, user => {

  currentUser = user;

  $("loginScreen").classList.toggle("hidden", !!user);

  $("app").classList.toggle("hidden", !user);

  if (user) {

    $("loginPassword").value = "";

    migrationChecked = false;

    startPatientListener();

    prepareForm();

  } else {

    if (unsubscribePatients) {
      unsubscribePatients();
    }

    unsubscribePatients = null;

    patients = [];

    editingPatientId = null;

    render();
  }
});


/* =========================================
   FECHA ACTUAL
========================================= */

$("today").textContent = new Date().toLocaleDateString(
  "es-SV",
  {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  }
);


prepareForm();

