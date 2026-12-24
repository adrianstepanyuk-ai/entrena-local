import { eraseState, readState, writeState } from "./db.js";
import { exerciseWarning, healthGuidance, trainingPrescription } from "./health.js";

const root = document.querySelector("#app");
const toastEl = document.querySelector("#toast");
const todayISO = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const uid = () => crypto.randomUUID();
const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("es", { day: "numeric", month: "short" });
const catalog = [
  { name: "Sentadilla goblet", muscle: "Pierna", type: "strength", tags: ["sentadilla", "rodilla"], equipment: "Mancuerna" },
  { name: "Prensa de piernas", muscle: "Pierna", type: "strength", tags: ["rodilla"], equipment: "Máquina" },
  { name: "Peso muerto rumano", muscle: "Pierna", type: "strength", tags: ["peso muerto", "espalda"], equipment: "Mancuerna" },
  { name: "Puente de glúteo", muscle: "Glúteo", type: "strength", tags: ["glúteo"], equipment: "Peso corporal" },
  { name: "Press de pecho", muscle: "Pecho", type: "strength", tags: ["press", "hombro"], equipment: "Mancuerna" },
  { name: "Jalón al pecho", muscle: "Espalda", type: "strength", tags: ["espalda"], equipment: "Máquina" },
  { name: "Remo sentado", muscle: "Espalda", type: "strength", tags: ["remo", "espalda"], equipment: "Máquina" },
  { name: "Press de hombro", muscle: "Hombro", type: "strength", tags: ["press", "hombro"], equipment: "Mancuerna" },
  { name: "Curl de bíceps", muscle: "Brazo", type: "strength", tags: ["brazo"], equipment: "Mancuerna" },
  { name: "Plancha", muscle: "Core", type: "timed", tags: ["core"], equipment: "Peso corporal" },
  { name: "Caminata", muscle: "Cardio", type: "cardio", tags: ["bajo impacto"], equipment: "Sin material" },
  { name: "Bicicleta estática", muscle: "Cardio", type: "cardio", tags: ["bajo impacto"], equipment: "Máquina" },
  { name: "Correr", muscle: "Cardio", type: "cardio", tags: ["carrera", "impacto"], equipment: "Sin material" }
];
let state;
let wizard = null;
let timerInterval = null;
let toastTimeout = null;

const blankState = () => ({
  profile: null,
  sessions: [],
  exercises: catalog.map((exercise) => ({ ...exercise, id: uid(), builtin: true })),
  settings: { theme: "light", color: "#d7f56d", restSeconds: 75, sessionTypes: ["Fuerza", "Pierna", "Torso", "Cardio", "Movilidad"], groups: ["Pecho", "Espalda", "Hombro", "Brazo", "Pierna", "Glúteo", "Core", "Cardio"], customFields: [] },
  ui: { tab: "today", selectedDate: todayISO(), openSession: null, calendarMonth: todayISO().slice(0, 7), search: "" }
});

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

async function save() {
  try {
    const stored = { ...state, ui: { tab: state.ui.tab, selectedDate: state.ui.selectedDate, calendarMonth: state.ui.calendarMonth } };
    await writeState(stored);
  } catch (error) {
    console.error("No se pudieron guardar los cambios", error);
    toast("No se pudieron guardar los datos en este dispositivo.");
  }
}

function applyTheme() {
  const settings = state.settings;
  root.dataset.theme = settings.theme === "dark" ? "dark" : "light";
  root.style.setProperty("--accent", settings.color || "#d7f56d");
  document.querySelector('meta[name="theme-color"]').content = settings.theme === "dark" ? "#151a16" : "#f5f6f2";
}

function field(label, name, value = "", type = "text", attrs = "") {
  return `<div class="field"><label for="${escapeHTML(name)}">${escapeHTML(label)}</label><input id="${escapeHTML(name)}" name="${escapeHTML(name)}" type="${type}" value="${escapeHTML(value)}" ${attrs}></div>`;
}

function selectField(label, name, options, current = "") {
  return `<div class="field"><label for="${escapeHTML(name)}">${escapeHTML(label)}</label><select id="${escapeHTML(name)}" name="${escapeHTML(name)}">${options.map((item) => `<option ${current === item ? "selected" : ""}>${escapeHTML(item)}</option>`).join("")}</select></div>`;
}

function exerciseTypeField(current = "strength") {
  const options = [["strength", "Series y repeticiones"], ["timed", "Por tiempo"], ["cardio", "Cardio"]];
  return `<div class="field"><label for="type">Tipo de registro</label><select id="type" name="type">${options.map(([value, label]) => `<option value="${value}" ${current === value ? "selected" : ""}>${label}</option>`).join("")}</select></div>`;
}

function wizardStart(profile = null) {
  wizard = { step: 0, data: profile ? structuredClone(profile) : { name: "", age: "", sex: "", height: "", weight: "", goal: "", level: "", sport: "", days: "3", minutes: "45", equipment: [], health: { conditions: "", injuries: "", pain: "", surgeries: "", allergies: "", medication: "", restrictions: "" } }, editing: Boolean(profile) };
  render();
}

const wizardHeadings = [
  ["Empecemos por ti", "Estos datos sirven para ajustar las sugerencias. Puedes cambiar todo más adelante."],
  ["Tu manera de entrenar", "Cuéntanos qué quieres conseguir y con qué tiempo y material cuentas."],
  ["Cuidamos tu salud", "Comparte solo lo que quieras. Esta información se queda en este dispositivo."],
  ["Tu plan, a tu medida", "Revisa las respuestas. No ofrecemos diagnósticos ni sustituimos la valoración médica."]
];

function renderWizard() {
  const { step, data } = wizard;
  const [title, intro] = wizardHeadings[step];
  const progress = `<div class="step-progress">${wizardHeadings.map((_, index) => `<span class="${index <= step ? "active" : ""}"></span>`).join("")}</div>`;
  let content = "";
  if (step === 0) {
    content = `<div class="grid-2">
      ${field("Nombre", "name", data.name, "text", 'autocomplete="given-name" required')}
      ${field("Edad", "age", data.age, "number", 'min="1" max="120" inputmode="numeric" required')}
      ${selectField("Sexo (opcional)", "sex", ["Prefiero no decirlo", "Mujer", "Hombre", "No binario"], data.sex || "Prefiero no decirlo")}
      ${field("Altura (cm)", "height", data.height, "number", 'min="80" max="250" inputmode="decimal"')}
      ${field("Peso (kg)", "weight", data.weight, "number", 'min="20" max="350" step="0.1" inputmode="decimal"')}
    </div>`;
  } else if (step === 1) {
    const equipmentOptions = ["Sin material", "Mancuernas", "Barra", "Bandas", "Máquinas", "Bicicleta", "Cinta"];
    content = `${selectField("Objetivo", "goal", ["Bienestar", "Fuerza", "Resistencia", "Movilidad", "Ganar músculo"], data.goal || "Bienestar")}
      ${selectField("Nivel", "level", ["Principiante", "Intermedio", "Avanzado"], data.level || "Principiante")}
      ${field("Deporte que practicas (opcional)", "sport", data.sport)}
      <div class="grid-2">${field("Días disponibles por semana", "days", data.days, "number", 'min="1" max="7" inputmode="numeric"')}${field("Minutos por sesión", "minutes", data.minutes, "number", 'min="10" max="300" inputmode="numeric"')}</div>
      <div class="field"><span class="field-label">Material disponible</span><div class="choice-grid">${equipmentOptions.map((option) => `<label class="choice"><input type="checkbox" name="equipment" value="${option}" ${data.equipment?.includes(option) ? "checked" : ""}>${option}</label>`).join("")}</div></div>`;
  } else if (step === 2) {
    const health = data.health || {};
    content = `<div class="notice">Si tienes una enfermedad, lesión, dolor persistente o una prohibición médica, consulta con un profesional antes de iniciar o cambiar tu actividad.</div>
      ${field("Enfermedades (asma, diabetes, corazón…)", "conditions", health.conditions)}
      ${field("Lesiones", "injuries", health.injuries)}
      ${field("Dolores actuales", "pain", health.pain)}
      ${field("Operaciones", "surgeries", health.surgeries)}
      ${field("Alergias", "allergies", health.allergies)}
      ${field("Medicación", "medication", health.medication)}
      ${field("Ejercicios o movimientos prohibidos por un médico", "restrictions", health.restrictions)}
      <p class="disclaimer">Los datos de salud son privados en tu dispositivo. Puedes editarlos o borrarlos desde Ajustes.</p>`;
  } else {
    const warnings = healthGuidance(data);
    const minor = Number(data.age) < 18;
    content = `<div class="card"><div class="section-head"><h3>${escapeHTML(data.name)}, resumen</h3></div><p class="subtle">${escapeHTML(data.goal || "Bienestar")} · ${escapeHTML(data.level || "Principiante")} · ${escapeHTML(data.days || "3")} días/semana · ${escapeHTML(data.minutes || "45")} min</p><p class="subtle">Material: ${escapeHTML(data.equipment?.join(", ") || "sin material seleccionado")}</p></div>
      ${warnings.map((warning) => `<div class="notice danger">${escapeHTML(warning)}</div>`).join("")}
      ${minor ? `<div class="notice">Para menores de edad: entrena con supervisión adulta o de un entrenador. No plantees dietas de adelgazamiento ni busques cargas máximas.</div>` : ""}
      <div class="notice">Ritmo no diagnostica ni sustituye a un médico. Detén el ejercicio si sientes dolor, mareo o malestar.</div>`;
  }
  root.innerHTML = `<main class="wizard"><div class="wizard-content">
    <div class="brand"><span class="brand-mark">R</span><span>Ritmo</span></div>
    ${progress}<p class="eyebrow">Paso ${step + 1} de 4${wizard.editing ? " · Editar perfil" : ""}</p><h1>${title}</h1><p class="wizard-intro">${intro}</p>
    <form data-form="wizard"><div>${content}</div><div class="wizard-footer">
      ${step > 0 ? `<button class="secondary" type="button" data-action="wizard-back">Atrás</button>` : ""}
      <button class="primary" type="submit">${step === 3 ? (wizard.editing ? "Guardar cambios" : "Empezar") : "Continuar"} <span>→</span></button>
    </div></form></div></main>`;
}

const navItems = [
  ["today", "⌂", "Día"], ["week", "▦", "Semana"], ["calendar", "▣", "Calendario"],
  ["progress", "↗", "Progreso"], ["library", "▤", "Ejercicios"], ["settings", "⚙", "Ajustes"]
];

function render() {
  applyTheme();
  if (wizard) return renderWizard();
  if (!state.profile) return wizardStart();
  const page = state.ui.openSession ? renderSessionDetail() : renderTab();
  root.innerHTML = `<header class="topbar"><div class="brand"><span class="brand-mark">R</span><span>Ritmo</span></div><div class="topbar-actions"><button class="icon-button" data-action="profile" aria-label="Editar perfil">☺</button></div></header>
    ${page}
    <nav class="bottom-nav" aria-label="Navegación">${navItems.map(([id, icon, label]) => `<button class="nav-item ${state.ui.tab === id && !state.ui.openSession ? "active" : ""}" data-action="tab" data-tab="${id}"><span>${icon}</span><span>${label}</span></button>`).join("")}</nav>
    ${state.ui.modal ? renderModal() : ""}`;
}

function sessionsOn(date) {
  return state.sessions.filter((session) => session.date === date).sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
}

function sessionCard(session) {
  const count = session.exercises?.length || 0;
  return `<article class="card session-card"><div class="session-title" data-action="open-session" data-id="${session.id}">
    <span class="session-icon">◉</span><div><h3>${escapeHTML(session.name)}</h3><p>${count} ejercicios · ${Number(session.duration || 0)} min</p></div></div>
    <div class="button-row"><span class="pill ${session.completed ? "done" : ""}">${session.completed ? "Hecha" : formatDate(session.date)}</span><button class="small-button" data-action="session-menu" data-id="${session.id}" aria-label="Opciones de sesión">···</button></div></article>`;
}

function renderToday() {
  const daySessions = sessionsOn(state.ui.selectedDate);
  const totalMinutes = daySessions.reduce((total, session) => total + Number(session.duration || 0), 0);
  return `<main class="page"><section class="hero"><p class="eyebrow">${formatDate(state.ui.selectedDate)} · ${state.profile.level || "Tu plan"}</p><h1>${state.ui.selectedDate === todayISO() ? `Hola, ${escapeHTML(state.profile.name)}.` : "Tu día de entrenamiento."}</h1><p>${daySessions.length ? `${daySessions.length} sesión${daySessions.length === 1 ? "" : "es"} · ${totalMinutes} minutos` : "Un paso a la vez. Tu próxima sesión empieza cuando tú quieras."}</p></section>
    <div class="section-head"><h2>Sesión del día</h2><button class="small-button" data-action="new-session">＋ Nueva</button></div>
    ${daySessions.length ? daySessions.map(sessionCard).join("") : `<div class="card empty"><div class="empty-icon">✳</div><h3>Un espacio para moverte</h3><p>Crea una sesión o recupera una anterior como plantilla.</p><button class="primary" data-action="new-session">Crear sesión</button></div>`}
    <div class="section-head"><h2>Para ti</h2><small>${escapeHTML(state.profile.goal || "Bienestar")}</small></div>
    ${renderRecommendations()}
    ${daySessions.length ? `<div class="section-head"><h2>Resumen</h2></div><div class="stats-grid"><div class="stat-card"><strong>${daySessions.length}</strong><span>sesiones</span></div><div class="stat-card"><strong>${totalMinutes}</strong><span>minutos</span></div><div class="stat-card"><strong>${daySessions.reduce((sum, s) => sum + (s.exercises || []).length, 0)}</strong><span>ejercicios</span></div></div>` : ""}
    </main>`;
}

function renderRecommendations() {
  const equipment = state.profile.equipment || [];
  const options = state.exercises.filter((exercise) => {
    if (!equipment.length || equipment.includes("Sin material")) return true;
    return !exercise.equipment || exercise.equipment === "Peso corporal" || exercise.equipment === "Sin material" ||
      equipment.some((item) => item.toLowerCase().includes(exercise.equipment.toLowerCase()) || exercise.equipment.toLowerCase().includes(item.replace(/s$/, "").toLowerCase()));
  }).slice(0, 3);
  return `<div class="tag-list">${options.map((exercise) => {
    const warn = exerciseWarning(exercise, state.profile);
    return `<span class="tag" title="${escapeHTML(warn)}">${escapeHTML(exercise.name)}${warn ? " ⚠" : ""}</span>`;
  }).join("")}</div>${options.filter((exercise) => exerciseWarning(exercise, state.profile)).map((exercise) => `<div class="notice danger"><strong>${escapeHTML(exercise.name)}:</strong> ${escapeHTML(exerciseWarning(exercise, state.profile))}</div>`).join("")}<p class="disclaimer">Sugerencias orientativas, ajustadas a tus respuestas. Detente si algo duele.</p>`;
}

function renderSessionDetail() {
  const session = state.sessions.find((item) => item.id === state.ui.openSession);
  if (!session) { state.ui.openSession = null; return renderTab(); }
  const guidance = healthGuidance(state.profile);
  return `<main class="page"><button class="back-button" data-action="close-session" aria-label="Volver">←</button>
    <div class="section-head"><div><p class="eyebrow">${formatDate(session.date)}</p><h1>${escapeHTML(session.name)}</h1><p class="subtle">${Number(session.duration || 0)} min · ${(session.exercises || []).length} ejercicios</p></div><button class="small-button" data-action="session-menu" data-id="${session.id}">···</button></div>
    ${guidance.map((message) => `<div class="notice danger">${escapeHTML(message)}</div>`).join("")}
    <div class="button-row"><button class="primary" data-action="add-exercise" data-id="${session.id}">＋ Añadir ejercicio</button><button class="secondary" data-action="toggle-complete" data-id="${session.id}">${session.completed ? "Marcar pendiente" : "✓ Terminar sesión"}</button></div>
    ${(session.exercises || []).length ? session.exercises.map((exercise, index) => renderExerciseEntry(session, exercise, index)).join("") : `<div class="card empty"><div class="empty-icon">＋</div><h3>Empieza por un ejercicio</h3><p>Añádelo desde la biblioteca y apunta cada serie aquí.</p></div>`}
    ${session.customData && Object.keys(session.customData).length ? `<div class="section-head"><h2>Campos personalizados</h2></div><div class="card">${Object.entries(session.customData).map(([name, value]) => `<p><strong>${escapeHTML(name)}:</strong> ${escapeHTML(value)}</p>`).join("")}</div>` : ""}
    ${session.notes ? `<div class="section-head"><h2>Notas</h2></div><div class="card subtle">${escapeHTML(session.notes)}</div>` : ""}
    </main>`;
}

function renderExerciseEntry(session, exercise, index) {
  const warning = exerciseWarning(exercise, state.profile);
  const rows = exercise.sets || [];
  const isStrength = exercise.type === "strength";
  const isCardio = exercise.type === "cardio";
  const columns = isCardio ? ["min", "km", "kcal"] : isStrength ? ["reps", "kg"] : ["segundos", "—"];
  return `<article class="card exercise-card"><div class="exercise-card-head"><div><p class="eyebrow">${escapeHTML(exercise.muscle)} · ${isCardio ? "Cardio" : isStrength ? "Fuerza" : "Tiempo"}</p><h3>${escapeHTML(exercise.name)}</h3></div><div class="exercise-actions"><button class="small-button" data-action="move-exercise" data-session="${session.id}" data-index="${index}" data-dir="-1" aria-label="Subir ejercicio">↑</button><button class="small-button" data-action="move-exercise" data-session="${session.id}" data-index="${index}" data-dir="1" aria-label="Bajar ejercicio">↓</button><button class="small-button" data-action="exercise-menu" data-session="${session.id}" data-index="${index}" aria-label="Opciones">···</button></div></div>
    ${warning ? `<div class="notice danger">${escapeHTML(warning)}</div>` : ""}
    <div class="set-header ${isCardio ? "cardio" : ""}"><span></span>${columns.map((col) => `<span>${col}</span>`).join("")}<span>✓</span></div>
    ${rows.map((set, setIndex) => `<div class="set-row ${isCardio ? "cardio" : ""}"><span class="field-label">${setIndex + 1}</span>
      <input aria-label="Serie ${setIndex + 1} ${columns[0]}" type="number" min="0" inputmode="decimal" value="${escapeHTML(isCardio ? set.minutes ?? "" : isStrength ? set.reps ?? "" : set.seconds ?? "")}" data-action="set-value" data-session="${session.id}" data-exercise="${index}" data-set="${setIndex}" data-key="${isCardio ? "minutes" : isStrength ? "reps" : "seconds"}" placeholder="—">
      <input aria-label="Serie ${setIndex + 1} ${columns[1]}" type="number" min="0" inputmode="decimal" value="${escapeHTML(isCardio ? set.distance ?? "" : isStrength ? set.weight ?? "" : "")}" data-action="set-value" data-session="${session.id}" data-exercise="${index}" data-set="${setIndex}" data-key="${isCardio ? "distance" : isStrength ? "weight" : "unused"}" placeholder="${isCardio ? "km" : isStrength ? "kg" : "—"}" ${isCardio || isStrength ? "" : "disabled"}>
      ${isCardio ? `<input aria-label="Serie ${setIndex + 1} calorías" type="number" min="0" inputmode="numeric" value="${escapeHTML(set.calories ?? "")}" data-action="set-value" data-session="${session.id}" data-exercise="${index}" data-set="${setIndex}" data-key="calories" placeholder="kcal">` : ""}
      <button class="set-check ${set.done ? "checked" : ""}" data-action="toggle-set" data-session="${session.id}" data-exercise="${index}" data-set="${setIndex}" aria-label="${set.done ? "Desmarcar" : "Marcar"} serie ${setIndex + 1}">${set.done ? "✓" : "○"}</button>
    </div>`).join("")}
    <div class="button-row" style="margin-top:11px"><button class="small-button" data-action="add-set" data-session="${session.id}" data-exercise="${index}">＋ Serie</button><button class="small-button" data-action="rest-timer">⏱ Descanso ${state.settings.restSeconds}s</button></div>
    ${rows.some((set) => set.done) ? `<p class="set-summary">${rows.filter((set) => set.done).length} de ${rows.length} series completadas</p>` : ""}
    </article>`;
}

function renderWeek() {
  const start = new Date(`${state.ui.selectedDate}T12:00:00`);
  const weekStart = new Date(start);
  weekStart.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return date.toISOString().slice(0, 10);
  });
  const totalSessions = days.reduce((sum, day) => sum + sessionsOn(day).length, 0);
  const totalMinutes = days.reduce((sum, day) => sum + sessionsOn(day).reduce((mins, session) => mins + Number(session.duration || 0), 0), 0);
  return `<main class="page"><p class="eyebrow">Tu semana</p><h1>Un ritmo que suma.</h1><p class="subtle">Resumen de lunes a domingo. Toca un día para verlo.</p>
    <div class="day-strip">${days.map((day) => `<button class="day-cell ${day === state.ui.selectedDate ? "selected" : ""} ${sessionsOn(day).length ? "has-session" : ""}" data-action="select-date" data-date="${day}">${new Date(`${day}T12:00:00`).toLocaleDateString("es", { weekday: "short" })}<strong>${Number(day.slice(-2))}</strong></button>`).join("")}</div>
    <div class="stats-grid"><div class="stat-card"><strong>${totalSessions}</strong><span>sesiones</span></div><div class="stat-card"><strong>${totalMinutes}</strong><span>minutos</span></div><div class="stat-card"><strong>${days.reduce((sum, day) => sum + sessionsOn(day).reduce((n, s) => n + (s.exercises || []).length, 0), 0)}</strong><span>ejercicios</span></div></div>
    <div class="section-head"><h2>Sesiones</h2><button class="small-button" data-action="new-session">＋ Nueva</button></div>
    ${days.map((day) => sessionsOn(day).map(sessionCard).join("")).join("") || `<div class="card empty"><h3>Aún no hay sesiones esta semana</h3><p>Empieza con una sesión sencilla y construye tu hábito poco a poco.</p><button class="primary" data-action="new-session">Crear sesión</button></div>`}
    </main>`;
}

function renderCalendar() {
  const [year, month] = state.ui.calendarMonth.split("-").map(Number);
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const calendarDays = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (calendarDays.length % 7) calendarDays.push(null);
  return `<main class="page"><p class="eyebrow">Tu historial</p><h1>Calendario</h1>
    <div class="card"><div class="calendar-head"><button data-action="calendar-month" data-delta="-1">←</button><h2>${first.toLocaleDateString("es", { month: "long", year: "numeric" })}</h2><button data-action="calendar-month" data-delta="1">→</button></div>
      <div class="calendar-grid">${["L", "M", "X", "J", "V", "S", "D"].map((x) => `<span>${x}</span>`).join("")}${calendarDays.map((day) => {
        if (!day) return "<span></span>";
        const date = `${state.ui.calendarMonth}-${String(day).padStart(2, "0")}`;
        return `<button class="${sessionsOn(date).length ? "has-session" : ""} ${date === state.ui.selectedDate ? "selected" : ""}" data-action="select-date" data-date="${date}">${day}</button>`;
      }).join("")}</div></div>
    <div class="section-head"><h2>${formatDate(state.ui.selectedDate)}</h2><button class="small-button" data-action="new-session">＋ Añadir</button></div>
    ${sessionsOn(state.ui.selectedDate).map(sessionCard).join("") || `<div class="card empty"><p>No hay sesiones para este día.</p><button class="secondary" data-action="new-session">Crear sesión</button></div>`}
    </main>`;
}

function renderProgress() {
  const seen = new Map();
  state.sessions.forEach((session) => (session.exercises || []).forEach((exercise) => {
    const data = (exercise.sets || []).filter((set) => set.done);
    if (data.length) seen.set(exercise.name, { exercise, data, date: session.date });
  }));
  const options = [...seen.keys()];
  const selected = state.ui.progressExercise && seen.has(state.ui.progressExercise) ? state.ui.progressExercise : options[0];
  const values = selected ? state.sessions.flatMap((session) => (session.exercises || []).filter((exercise) => exercise.name === selected).flatMap((exercise) => (exercise.sets || []).filter((set) => set.done).map((set) => ({ ...set, date: session.date, type: exercise.type })))).slice(-10) : [];
  const metricOptions = values[0]?.type === "timed" ? [["seconds", "Tiempo · segundos"]] : values[0]?.type === "cardio" ? [["distance", "Distancia · km"], ["minutes", "Duración · min"], ["calories", "Calorías"]] : [["weight", "Peso · kg"], ["reps", "Repeticiones"]];
  const metric = metricOptions.length ? (metricOptions.some(([key]) => key === state.ui.progressMetric) ? state.ui.progressMetric : metricOptions[0][0]) : "weight";
  const numbers = values.map((value) => Number(value[metric] || 0));
  const max = Math.max(...numbers, 1);
  return `<main class="page"><p class="eyebrow">Tendencias</p><h1>Tu progreso.</h1><p class="subtle">Cada serie registrada cuenta. Compara tus últimas marcas por ejercicio.</p>
    ${options.length ? `<div class="field"><label for="progress-exercise">Ejercicio</label><select id="progress-exercise" data-action="progress-select">${options.map((option) => `<option ${option === selected ? "selected" : ""}>${escapeHTML(option)}</option>`).join("")}</select></div>
      <div class="field"><label for="progress-metric">Dato a comparar</label><select id="progress-metric" data-action="progress-metric">${metricOptions.map(([key, label]) => `<option value="${key}" ${metric === key ? "selected" : ""}>${label}</option>`).join("")}</select></div>
      <div class="card"><p class="eyebrow">${metricOptions.find(([key]) => key === metric)?.[1]}</p><h2>${escapeHTML(selected)}</h2>
      <div class="bar-chart">${values.map((value, index) => `<div class="bar-column"><div class="bar" title="${numbers[index]}" style="height:${Math.max(4, (numbers[index] / max) * 100)}%"></div><small>${formatDate(value.date)}</small></div>`).join("")}</div>
      <p class="subtle">Último registro: <strong>${numbers.at(-1) || 0} ${metric === "weight" ? "kg" : metric === "distance" ? "km" : ""}</strong> · ${values.length} series completadas</p></div>` :
      `<div class="card empty"><div class="empty-icon">↗</div><h3>Tu progreso empieza aquí</h3><p>Marca las series como hechas para crear una gráfica con tus cargas, repeticiones o tiempos.</p><button class="primary" data-action="tab" data-tab="today">Ir a mi día</button></div>`}
    </main>`;
}

function renderLibrary() {
  const search = (state.ui.search || "").toLocaleLowerCase("es");
  const exercises = state.exercises.filter((exercise) => `${exercise.name} ${exercise.muscle}`.toLocaleLowerCase("es").includes(search));
  return `<main class="page"><p class="eyebrow">Tu biblioteca</p><h1>Ejercicios</h1><p class="subtle">Tus ejercicios y los de Ritmo, siempre editables.</p>
    <div class="button-row"><button class="primary" data-action="new-library-exercise">＋ Nuevo ejercicio</button></div>
    <div class="field search-box" style="margin-top:15px"><input aria-label="Buscar ejercicio" placeholder="Buscar ejercicio o grupo…" value="${escapeHTML(state.ui.search || "")}" data-action="search"></div>
    ${exercises.map((exercise) => `<article class="card session-card"><div class="session-title"><span class="session-icon">◉</span><div><h3>${escapeHTML(exercise.name)}</h3><p>${escapeHTML(exercise.muscle)} · ${exercise.type === "strength" ? "Fuerza" : exercise.type === "cardio" ? "Cardio" : "Tiempo"}</p></div></div><button class="small-button" data-action="library-menu" data-id="${exercise.id}">···</button></article>`).join("") || `<div class="card empty"><p>No encontramos ejercicios.</p></div>`}
    </main>`;
}

function renderSettings() {
  const profile = state.profile;
  return `<main class="page"><p class="eyebrow">Tu espacio</p><h1>Ajustes</h1>
    <div class="card"><div class="session-card"><div class="session-title"><span class="session-icon">☺</span><div><h3>${escapeHTML(profile.name)}</h3><p>${escapeHTML(profile.goal || "Objetivo")} · ${escapeHTML(profile.level || "Nivel")}</p></div></div><button class="small-button" data-action="profile">Editar</button></div></div>
    <div class="section-head"><h2>Personalización</h2></div><div class="card">
      <div class="setting-row"><div><h3>Tema</h3><p>Adapta la app a tu preferencia</p></div><select data-action="setting" data-key="theme"><option value="light" ${state.settings.theme === "light" ? "selected" : ""}>Claro</option><option value="dark" ${state.settings.theme === "dark" ? "selected" : ""}>Oscuro</option></select></div>
      <div class="setting-row"><div><h3>Color de acento</h3><p>Elige tu color</p></div><input aria-label="Color de acento" type="color" value="${escapeHTML(state.settings.color)}" data-action="setting" data-key="color"></div>
      <div class="setting-row"><div><h3>Descanso</h3><p>Duración del cronómetro</p></div><select data-action="setting" data-key="restSeconds">${[30, 45, 60, 75, 90, 120, 180].map((n) => `<option value="${n}" ${Number(state.settings.restSeconds) === n ? "selected" : ""}>${n} s</option>`).join("")}</select></div>
      <div class="setting-row"><div><h3>Tipos de sesión</h3><p>${escapeHTML(state.settings.sessionTypes.join(" · "))}</p></div><button class="small-button" data-action="customize" data-kind="sessionTypes">＋</button></div>
      <div class="setting-row"><div><h3>Grupos musculares</h3><p>${escapeHTML(state.settings.groups.join(" · "))}</p></div><button class="small-button" data-action="customize" data-kind="groups">＋</button></div>
      <div class="setting-row"><div><h3>Campos personalizados</h3><p>${escapeHTML(state.settings.customFields.join(" · ") || "Añade tus propios campos")}</p></div><button class="small-button" data-action="customize" data-kind="customFields">＋</button></div>
    </div>
    <div class="section-head"><h2>Privacidad y copia</h2></div><div class="card">
      <div class="setting-row"><div><h3>Exportar copia</h3><p>Descarga tus datos, incluido el perfil de salud.</p></div><button class="small-button" data-action="export">Exportar</button></div>
      <div class="setting-row"><div><h3>Importar copia</h3><p>Restaura un archivo exportado anteriormente.</p></div><button class="small-button" data-action="import">Importar</button></div>
      <div class="setting-row"><div><h3>Borrar datos de salud</h3><p>Elimina la información de salud guardada en este móvil.</p></div><button class="danger-button" data-action="clear-health">Borrar</button></div>
      <div class="setting-row"><div><h3>Borrar todos mis datos</h3><p>Elimina el perfil, sesiones y biblioteca de este dispositivo.</p></div><button class="danger-button" data-action="clear-all">Borrar todo</button></div>
    </div>
    <p class="install-hint" style="margin-top:13px">Instalar en Android: abre el menú ⋮ de Chrome y toca «Instalar aplicación» o «Añadir a pantalla de inicio». La app puede usarse sin conexión después de la primera carga. Los datos no salen de este dispositivo.</p>
    <p class="disclaimer">Ritmo es una herramienta de registro, no una recomendación médica. Ante enfermedades, lesiones, dolor o dudas, consulta a un profesional sanitario.</p>
    </main>`;
}

function renderTab() {
  switch (state.ui.tab) {
    case "week": return renderWeek();
    case "calendar": return renderCalendar();
    case "progress": return renderProgress();
    case "library": return renderLibrary();
    case "settings": return renderSettings();
    default: return renderToday();
  }
}

function lastPerformed(name) {
  const prior = state.sessions.filter((session) => session.id !== state.ui.openSession).sort((a, b) => b.date.localeCompare(a.date));
  for (const session of prior) {
    const exercise = (session.exercises || []).find((item) => item.name === name);
    if (exercise) return { session, exercise };
  }
  return null;
}

function modalFrame(title, body, form = true) {
  return `<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}">
    <div class="modal-head"><h2>${escapeHTML(title)}</h2><button class="close-button" data-action="close-modal" aria-label="Cerrar">×</button></div>
    ${form ? `<form data-form="${form}">${body}</form>` : body}
    </section></div>`;
}

function renderModal() {
  const modal = state.ui.modal;
  if (modal.type === "session") {
    const session = state.sessions.find((item) => item.id === modal.id);
    const types = state.settings.sessionTypes.length ? state.settings.sessionTypes : ["Fuerza"];
    return modalFrame(session ? "Editar sesión" : "Nueva sesión", `${field("Nombre de la sesión", "name", session?.name || "", "text", 'required placeholder="Ej. Pierna"')}
      ${selectField("Tipo de sesión", "type", types, session?.type || types[0])}
      <div class="grid-2">      ${field("Fecha", "date", session?.date || state.ui.selectedDate, "date", "required")}${field("Duración total (min)", "duration", session?.duration || "", "number", 'min="0" inputmode="numeric"')}</div>
      ${state.settings.customFields.map((name, index) => field(name, `custom-${index}`, session?.customData?.[name] || "")).join("")}
      <div class="field"><label for="notes">Notas</label><textarea id="notes" name="notes" placeholder="Cómo te sentiste, detalles…">${escapeHTML(session?.notes || "")}</textarea></div>
      <button class="primary wide" type="submit">Guardar sesión</button>`, "session");
  }
  if (modal.type === "add-exercise") {
    const session = state.sessions.find((item) => item.id === modal.sessionId);
    const exercises = state.exercises;
    const selected = exercises.find((item) => item.id === modal.exerciseId);
    const last = selected ? lastPerformed(selected.name) : null;
    const prescription = selected ? trainingPrescription(state.profile, selected) : null;
    const recommendation = selected && exerciseWarning(selected, state.profile);
    const past = last ? `Última vez · ${formatDate(last.session.date)}: ${(last.exercise.sets || []).map((set) => set.done ? `${set.reps ? `${set.reps} reps` : ""}${set.weight ? ` × ${set.weight} kg` : ""}${set.seconds ? `${set.seconds}s` : ""}${set.distance ? `${set.distance} km` : ""}` : "").filter(Boolean).join(" · ")}` : selected ? "Aún no tienes registros anteriores de este ejercicio." : "";
    const typeLabel = selected?.type === "timed" ? "por tiempo" : selected?.type === "cardio" ? "cardio" : "series y repeticiones";
    return modalFrame("Añadir ejercicio", `${selectField("Ejercicio", "exerciseId", exercises.map((item) => `${item.name} · ${item.muscle}`), selected ? `${selected.name} · ${selected.muscle}` : "")}
      <input type="hidden" name="sessionId" value="${session?.id || modal.sessionId}">
      <div class="field"><label for="setCount">Número de series (orientativo)</label><input id="setCount" name="setCount" type="number" min="1" max="20" value="${prescription?.sets || 3}"></div>
      ${past ? `<div class="notice">${escapeHTML(past)}</div>` : ""}
      ${selected && prescription ? `<div class="notice">${typeLabel} · ${escapeHTML(prescription.note)}${prescription.note.includes("No busques") ? "" : ` · Descanso ${prescription.rest}s`}</div>` : ""}
      ${recommendation ? `<div class="notice danger">${escapeHTML(recommendation)}</div>` : ""}
      <button class="primary wide" type="submit">Añadir a la sesión</button>`, "add-exercise");
  }
  if (modal.type === "exercise-edit") {
    const exercise = state.sessions.find((item) => item.id === modal.sessionId)?.exercises?.[modal.index];
    if (!exercise) return "";
    const isStrength = exercise.type === "strength";
    const isCardio = exercise.type === "cardio";
    const rows = (exercise.sets || []).map((set, index) => {
      const firstLabel = isCardio ? "min" : isStrength ? "reps" : "seg";
      const secondLabel = isCardio ? "km" : isStrength ? "kg" : "—";
      return `<div class="set-row"><span>${index + 1}</span><input name="value-${index}" type="number" value="${escapeHTML(isCardio ? set.minutes ?? "" : isStrength ? set.reps ?? "" : set.seconds ?? "")}" placeholder="${firstLabel}"><input name="second-${index}" type="number" value="${escapeHTML(isCardio ? set.distance ?? "" : set.weight ?? "")}" placeholder="${secondLabel}" ${isCardio || isStrength ? "" : "disabled"}><button class="set-check ${set.done ? "checked" : ""}" type="button" data-action="toggle-set-modal" data-index="${index}">${set.done ? "✓" : "○"}</button></div>`;
    }).join("");
    return modalFrame("Editar ejercicio", `${field("Nombre", "name", exercise.name, "text", "required")}
      ${selectField("Grupo muscular", "muscle", state.settings.groups, exercise.muscle)}
      <p class="disclaimer">Tipo de registro: ${exercise.type === "strength" ? "series y repeticiones" : exercise.type === "timed" ? "por tiempo" : "cardio"} · Para cambiarlo, edita el ejercicio en la biblioteca.</p>
      <p class="field-label">Series (marca ✓ las completadas)</p><div class="set-header"><span></span><span>${isCardio ? "min" : isStrength ? "reps" : "seg"}</span><span>${isCardio ? "km" : "kg"}</span><span>✓</span></div><div>${rows}</div>
      ${field("Calorías (cardio, opcional)", "calories", exercise.sets?.[0]?.calories || "", "number", 'min="0"')}
      <button class="secondary" type="button" data-action="add-edit-set">＋ Añadir serie</button>
      <button class="primary wide" type="submit" style="margin-top:12px">Guardar ejercicio</button>`, "exercise-edit");
  }
  if (modal.type === "library") {
    const exercise = state.exercises.find((item) => item.id === modal.id);
    return modalFrame(exercise ? "Editar ejercicio" : "Nuevo ejercicio", `${field("Nombre", "name", exercise?.name || "", "text", "required")}
      ${selectField("Grupo muscular", "muscle", state.settings.groups, exercise?.muscle || state.settings.groups[0])}
      ${exerciseTypeField(exercise?.type || "strength")}
      ${field("Material (opcional)", "equipment", exercise?.equipment || "")}
      <button class="primary wide" type="submit">Guardar en biblioteca</button>`, "library");
  }
  if (modal.type === "customize") {
    const kind = modal.kind;
    const label = kind === "sessionTypes" ? "tipo de sesión" : kind === "groups" ? "grupo muscular" : "campo personalizado";
    return modalFrame(`Añadir ${label}`, `${field("Nombre", "value", "", "text", "required")}<button class="primary wide" type="submit">Añadir</button>`, "customize");
  }
  if (modal.type === "session-menu") {
    const session = state.sessions.find((item) => item.id === modal.id);
    if (!session) return "";
    return modalFrame("Opciones de sesión", `<div class="button-row" style="display:grid"><button class="secondary" data-action="edit-session" data-id="${session.id}">Editar sesión</button><button class="secondary" data-action="duplicate-session" data-id="${session.id}">Duplicar como plantilla</button><button class="danger-button" data-action="delete-session" data-id="${session.id}">Borrar sesión</button></div>`, false);
  }
  if (modal.type === "exercise-menu") {
    return modalFrame("Opciones de ejercicio", `<div class="button-row" style="display:grid"><button class="secondary" data-action="edit-session-exercise" data-session="${modal.sessionId}" data-index="${modal.index}">Editar series y datos</button><button class="danger-button" data-action="remove-session-exercise" data-session="${modal.sessionId}" data-index="${modal.index}">Quitar de la sesión</button></div>`, false);
  }
  if (modal.type === "library-menu") {
    const exercise = state.exercises.find((item) => item.id === modal.id);
    return modalFrame("Opciones de ejercicio", `<div class="button-row" style="display:grid"><button class="secondary" data-action="edit-library" data-id="${modal.id}">Editar ejercicio</button><button class="danger-button" data-action="delete-library" data-id="${modal.id}">Borrar de mi biblioteca</button></div>`, false);
  }
  if (modal.type === "timer") {
    return modalFrame("Descanso", `<div class="timer-card"><span>Tiempo restante</span><strong class="timer-value" id="timer-value">${modal.remaining}</strong></div><div class="button-row" style="margin-top:14px"><button class="primary" data-action="timer-toggle">${modal.running ? "Pausar" : "Iniciar"}</button><button class="secondary" data-action="timer-reset">Reiniciar</button><button class="secondary" data-action="timer-adjust" data-delta="30">+30 s</button></div>`, false);
  }
  return "";
}

function dataObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function updateWizard(form) {
  const formData = new FormData(form);
  if (wizard.step === 0) {
    Object.assign(wizard.data, Object.fromEntries(formData.entries()));
  } else if (wizard.step === 1) {
    Object.assign(wizard.data, Object.fromEntries(formData.entries()));
    wizard.data.equipment = formData.getAll("equipment");
  } else if (wizard.step === 2) {
    wizard.data.health = Object.fromEntries(formData.entries());
  }
}

function setModal(modal) {
  state.ui.modal = modal;
  render();
}

function updateSession(sessionId, callback) {
  const session = state.sessions.find((item) => item.id === sessionId);
  if (!session) return;
  callback(session);
  save().then(render);
}

function downloadBackup() {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data: { profile: state.profile, sessions: state.sessions, exercises: state.exercises, settings: state.settings } }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement("a"), { href: url, download: `ritmo-copia-${todayISO()}.json` });
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportImportFile() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      const data = backup.data || backup;
      if (!data.profile || !Array.isArray(data.sessions) || !Array.isArray(data.exercises) || !data.settings) throw new Error("Formato de copia no reconocido.");
      if (!confirm("Importar esta copia reemplazará los datos actuales de este dispositivo. ¿Continuar?")) return;
      state = { ...blankState(), ...data, ui: state.ui };
      await save();
      toast("Copia restaurada.");
      render();
    } catch (error) {
      console.error("Error al importar copia", error);
      toast(error instanceof SyntaxError ? "El archivo no es un JSON válido." : error.message || "No se pudo importar la copia.");
    }
  });
  input.click();
}

root.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (action === "wizard-back") { wizard.step = Math.max(0, wizard.step - 1); return render(); }
  if (action === "tab") { state.ui.tab = button.dataset.tab; state.ui.openSession = null; await save(); return render(); }
  if (action === "profile") return wizardStart(state.profile);
  if (action === "new-session") return setModal({ type: "session" });
  if (action === "open-session") { state.ui.openSession = id; return render(); }
  if (action === "close-session") { state.ui.openSession = null; return render(); }
  if (action === "session-menu") return setModal({ type: "session-menu", id });
  if (action === "edit-session") { state.ui.modal = { type: "session", id }; return render(); }
  if (action === "duplicate-session") {
    const source = state.sessions.find((item) => item.id === id);
    if (!source) return;
    const copy = structuredClone(source);
    copy.id = uid();
    copy.date = state.ui.selectedDate;
    copy.name = `${source.name} (copia)`;
    copy.completed = false;
    copy.createdAt = new Date().toISOString();
    copy.exercises = (copy.exercises || []).map((exercise) => ({ ...exercise, sets: (exercise.sets || []).map((set) => ({ ...set, done: false })) }));
    state.sessions.push(copy);
    state.ui.modal = null;
    await save(); toast("Sesión duplicada como plantilla."); return render();
  }
  if (action === "delete-session") {
    if (!confirm("¿Borrar esta sesión y sus registros?")) return;
    state.sessions = state.sessions.filter((session) => session.id !== id);
    state.ui.modal = null;
    state.ui.openSession = null;
    await save(); return render();
  }
  if (action === "toggle-complete") return updateSession(id, (session) => { session.completed = !session.completed; });
  if (action === "add-exercise") return setModal({ type: "add-exercise", sessionId: id });
  if (action === "exercise-menu") return setModal({ type: "exercise-menu", sessionId: button.dataset.session, index: Number(button.dataset.index) });
  if (action === "edit-session-exercise") return setModal({ type: "exercise-edit", sessionId: button.dataset.session, index: Number(button.dataset.index) });
  if (action === "remove-session-exercise") {
    const session = state.sessions.find((item) => item.id === button.dataset.session);
    if (session) session.exercises.splice(Number(button.dataset.index), 1);
    state.ui.modal = null;
    await save(); return render();
  }
  if (action === "move-exercise") {
    const session = state.sessions.find((item) => item.id === button.dataset.session);
    const index = Number(button.dataset.index), next = index + Number(button.dataset.dir);
    if (session && next >= 0 && next < session.exercises.length) [session.exercises[index], session.exercises[next]] = [session.exercises[next], session.exercises[index]];
    await save(); return render();
  }
  if (action === "toggle-set") return updateSession(button.dataset.session, (session) => {
    const row = session.exercises[Number(button.dataset.exercise)]?.sets?.[Number(button.dataset.set)];
    if (row) row.done = !row.done;
  });
  if (action === "add-set") return updateSession(button.dataset.session, (session) => {
    const exercise = session.exercises[Number(button.dataset.exercise)];
    if (exercise) exercise.sets.push({ reps: "", weight: "", seconds: "", minutes: "", distance: "", calories: "", done: false });
  });
  if (action === "rest-timer") {
    const seconds = Number(state.settings.restSeconds || 75);
    setModal({ type: "timer", remaining: seconds, initial: seconds, running: false });
    return;
  }
  if (action === "toggle-set-modal") { button.classList.toggle("checked"); button.textContent = button.classList.contains("checked") ? "✓" : "○"; return; }
  if (action === "add-edit-set") {
    const modal = root.querySelector(".modal");
    const setRows = modal.querySelector(".set-header")?.nextElementSibling;
    const count = setRows?.querySelectorAll(".set-row").length || 0;
    const type = modal.querySelector('[name="type"]')?.value || "strength";
    const cardio = type === "cardio", timed = type === "timed";
    setRows?.insertAdjacentHTML("beforeend", `<div class="set-row"><span>${count + 1}</span><input name="value-${count}" type="number" placeholder="${cardio ? "min" : timed ? "seg" : "reps"}"><input name="second-${count}" type="number" placeholder="${cardio ? "km" : "kg"}" ${cardio || !timed ? "" : "disabled"}><button class="set-check" type="button" data-action="toggle-set-modal">○</button></div>`);
    return;
  }
  if (action === "select-date") {
    state.ui.selectedDate = button.dataset.date;
    if (state.ui.tab === "calendar") state.ui.calendarMonth = button.dataset.date.slice(0, 7);
    await save(); return render();
  }
  if (action === "calendar-month") {
    const date = new Date(`${state.ui.calendarMonth}-01T12:00:00`);
    date.setMonth(date.getMonth() + Number(button.dataset.delta));
    state.ui.calendarMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return render();
  }
  if (action === "new-library-exercise") return setModal({ type: "library" });
  if (action === "library-menu") return setModal({ type: "library-menu", id });
  if (action === "edit-library") return setModal({ type: "library", id });
  if (action === "delete-library") {
    if (!confirm("¿Quitar este ejercicio de tu biblioteca? Los registros existentes no se borrarán.")) return;
    state.exercises = state.exercises.filter((exercise) => exercise.id !== id);
    state.ui.modal = null;
    await save(); return render();
  }
  if (action === "customize") return setModal({ type: "customize", kind: button.dataset.kind });
  if (action === "close-modal") { clearInterval(timerInterval); state.ui.modal = null; return render(); }
  if (action === "backdrop" && event.target === button) { clearInterval(timerInterval); state.ui.modal = null; return render(); }
  if (action === "export") return downloadBackup();
  if (action === "import") return exportImportFile();
  if (action === "clear-health") {
    if (!confirm("¿Borrar todas las respuestas sobre salud de este dispositivo?")) return;
    state.profile.health = { conditions: "", injuries: "", pain: "", surgeries: "", allergies: "", medication: "", restrictions: "" };
    await save(); toast("Datos de salud borrados."); return render();
  }
  if (action === "clear-all") {
    if (!confirm("Esto borrará de forma permanente tu perfil, sesiones y ajustes guardados en este dispositivo. ¿Continuar?")) return;
    await eraseState(); state = blankState(); wizard = null; return render();
  }
  if (action === "timer-toggle") {
    const modal = state.ui.modal;
    if (!modal.running) {
      modal.running = true;
      clearInterval(timerInterval);
      timerInterval = setInterval(() => {
        if (!state.ui.modal || state.ui.modal.type !== "timer") return clearInterval(timerInterval);
        state.ui.modal.remaining = Math.max(0, state.ui.modal.remaining - 1);
        const value = document.querySelector("#timer-value");
        if (value) value.textContent = state.ui.modal.remaining;
        if (!state.ui.modal.remaining) { clearInterval(timerInterval); state.ui.modal.running = false; toast("Descanso terminado."); }
      }, 1000);
    } else { modal.running = false; clearInterval(timerInterval); }
    return render();
  }
  if (action === "timer-reset") {
    clearInterval(timerInterval);
    state.ui.modal.remaining = state.ui.modal.initial;
    state.ui.modal.running = false;
    return render();
  }
  if (action === "timer-adjust") {
    state.ui.modal.remaining += Number(button.dataset.delta);
    state.ui.modal.initial = state.ui.modal.remaining;
    const value = document.querySelector("#timer-value");
    if (value) value.textContent = state.ui.modal.remaining;
    return;
  }
});

root.addEventListener("input", (event) => {
  const target = event.target;
  if (target.dataset.action === "search") {
    const start = target.selectionStart;
    state.ui.search = target.value;
    render();
    const input = root.querySelector('[data-action="search"]');
    input?.focus(); input?.setSelectionRange(start, start);
  }
});

root.addEventListener("change", async (event) => {
  const target = event.target;
  if (target.dataset.action === "set-value") {
    const session = state.sessions.find((item) => item.id === target.dataset.session);
    const row = session?.exercises?.[Number(target.dataset.exercise)]?.sets?.[Number(target.dataset.set)];
    if (row) row[target.dataset.key] = target.value === "" ? "" : Number(target.value);
    return save();
  }
  if (target.dataset.action === "setting") {
    const key = target.dataset.key;
    state.settings[key] = key === "restSeconds" ? Number(target.value) : target.value;
    await save(); return render();
  }
  if (target.dataset.action === "progress-select") {
    state.ui.progressExercise = target.value;
    return render();
  }
  if (target.dataset.action === "progress-metric") {
    state.ui.progressMetric = target.value;
    return render();
  }
  if (target.name === "exerciseId" && state.ui.modal?.type === "add-exercise") {
    const exercise = state.exercises.find((item) => `${item.name} · ${item.muscle}` === target.value);
    if (exercise) {
      state.ui.modal.exerciseId = exercise.id;
      return render();
    }
  }
});

root.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const formType = form.dataset.form;
  if (formType === "wizard") {
    if (wizard.step < 3) {
      updateWizard(form);
      wizard.step += 1;
      return render();
    }
    const useAdaptiveRest = !wizard.editing || Number(state.settings.restSeconds) === trainingPrescription(state.profile, {}).rest;
    state.profile = { ...wizard.data, age: Number(wizard.data.age), height: Number(wizard.data.height || 0), weight: Number(wizard.data.weight || 0) };
    if (useAdaptiveRest) state.settings.restSeconds = trainingPrescription(state.profile, {}).rest;
    wizard = null;
    await save(); toast("Perfil guardado en este dispositivo."); return render();
  }
  const values = dataObject(form);
  const modal = state.ui.modal;
  if (formType === "session") {
    const existing = modal.id ? state.sessions.find((item) => item.id === modal.id) : null;
    const session = { ...(existing || { id: uid(), createdAt: new Date().toISOString(), exercises: [], completed: false }), name: values.name.trim(), type: values.type, date: values.date, duration: Number(values.duration || 0), notes: values.notes || "" };
    session.customData = Object.fromEntries(state.settings.customFields.map((name, index) => [name, values[`custom-${index}`] || ""]).filter(([, value]) => value));
    if (existing) Object.assign(existing, session); else state.sessions.push(session);
    state.ui.selectedDate = session.date;
    state.ui.tab = "today";
    state.ui.modal = null;
    await save(); toast(existing ? "Sesión actualizada." : "Sesión creada."); return render();
  }
  if (formType === "add-exercise") {
    const session = state.sessions.find((item) => item.id === values.sessionId);
    const exerciseDef = state.exercises.find((item) => `${item.name} · ${item.muscle}` === values.exerciseId);
    if (!session || !exerciseDef) return toast("Elige un ejercicio válido.");
    const count = Math.max(1, Math.min(20, Number(values.setCount || 3)));
    const prescription = trainingPrescription(state.profile, exerciseDef);
    const old = lastPerformed(exerciseDef.name)?.exercise;
    const sets = Array.from({ length: count }, (_, index) => {
      const base = old?.sets?.[index] || {};
      return { reps: exerciseDef.type === "strength" ? base.reps ?? prescription.reps : "", weight: exerciseDef.type === "strength" ? base.weight ?? "" : "", seconds: exerciseDef.type === "timed" ? base.seconds ?? 30 : "", minutes: "", distance: "", calories: "", done: false };
    });
    session.exercises.push({ ...structuredClone(exerciseDef), sets });
    state.ui.modal = null;
    await save(); toast("Ejercicio añadido; ya puedes registrar tus series."); return render();
  }
  if (formType === "library") {
    const exercise = modal.id ? state.exercises.find((item) => item.id === modal.id) : null;
    const value = { name: values.name.trim(), muscle: values.muscle, type: values.type, equipment: values.equipment || "", tags: [], builtin: false };
    if (exercise) Object.assign(exercise, value); else state.exercises.push({ ...value, id: uid() });
    state.ui.modal = null;
    await save(); toast("Biblioteca actualizada."); return render();
  }
  if (formType === "customize") {
    const value = values.value.trim();
    if (!value) return;
    const list = state.settings[modal.kind];
    if (!list.includes(value)) list.push(value);
    state.ui.modal = null;
    await save(); return render();
  }
  if (formType === "exercise-edit") {
    const session = state.sessions.find((item) => item.id === modal.sessionId);
    const exercise = session?.exercises?.[modal.index];
    if (!exercise) return;
    const entryRows = [...form.querySelectorAll(".set-row")];
    exercise.name = values.name.trim();
    exercise.muscle = values.muscle;
    exercise.sets = entryRows.map((row, index) => {
      const was = exercise.sets[index] || {};
      const check = row.querySelector(".set-check");
      const val = row.querySelector(`[name="value-${index}"]`)?.value || "";
      const second = row.querySelector(`[name="second-${index}"]`)?.value || "";
      const set = { ...was, done: Boolean(check?.classList.contains("checked")) };
      if (exercise.type === "cardio") { set.minutes = Number(val || 0); set.distance = Number(second || 0); set.calories = Number(values.calories || 0); }
      else if (exercise.type === "timed") set.seconds = Number(val || 0);
      else { set.reps = Number(val || 0); set.weight = Number(second || 0); }
      return set;
    });
    state.ui.modal = null;
    await save(); return render();
  }
});

async function start() {
  try {
    state = await readState() || blankState();
    state = { ...blankState(), ...state, settings: { ...blankState().settings, ...state.settings }, ui: { ...blankState().ui, ...state.ui } };
    if (!state.profile) return wizardStart();
    render();
  } catch (error) {
    console.error("No se pudo abrir la base local", error);
    state = blankState();
    root.innerHTML = `<main class="page"><div class="card notice danger"><h1>No se pudo abrir el almacenamiento local</h1><p>${escapeHTML(error.message)}</p><p>Comprueba que el navegador permita guardar datos del sitio e inténtalo de nuevo.</p></div></main>`;
  }
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch((error) => console.error("No se pudo registrar el modo sin conexión", error)));
}

start();
