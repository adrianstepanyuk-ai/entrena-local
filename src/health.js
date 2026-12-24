const safetyRules = [
  { words: ["corazón", "cardí", "infarto", "arritmia", "desmayo", "síncope"], message: "Has indicado una condición que puede requerir valoración profesional. Consulta con un médico antes de entrenar." },
  { words: ["diabetes"], message: "Con diabetes, acuerda con tu equipo médico cómo ajustar la actividad y vigilar la glucosa." },
  { words: ["asma"], message: "Con asma, sigue tu plan médico y detente si aparecen síntomas respiratorios." },
  { words: ["lesión reciente", "operación reciente", "cirugía reciente"], message: "Una lesión u operación reciente requiere autorización profesional antes de retomar el ejercicio." }
];

export function healthGuidance(profile) {
  const health = profile?.health || {};
  const text = [health.conditions, health.injuries, health.pain, health.surgeries, health.allergies, health.medication, health.restrictions]
    .filter(Boolean).join(" ").toLocaleLowerCase("es");
  return safetyRules.filter((rule) => rule.words.some((word) => text.includes(word))).map((rule) => rule.message);
}

export function exerciseWarning(exercise, profile) {
  const text = [profile?.health?.injuries, profile?.health?.pain, profile?.health?.surgeries, profile?.health?.restrictions]
    .filter(Boolean).join(" ").toLocaleLowerCase("es");
  if (!text) return "";
  const tags = (exercise.tags || []).join(" ").toLocaleLowerCase("es");
  const movement = `${exercise.name} ${exercise.muscle} ${tags}`.toLocaleLowerCase("es");
  const areas = [
    { words: ["rodilla", "menisco", "tobillo"], group: ["pierna", "glúteo"], movement: ["salto", "sentadilla", "zancada", "carrera"], alternative: "Prueba una variante sentada o de bajo impacto, solo si no causa dolor." },
    { words: ["espalda", "lumbar", "hernia"], group: ["espalda", "pierna"], movement: ["peso muerto", "remo", "sentadilla"], alternative: "Valora una variante con apoyo y recorrido cómodo; consulta con un profesional." },
    { words: ["hombro", "manguito"], group: ["hombro", "pecho"], movement: ["press", "elevación", "flexión"], alternative: "Prueba un movimiento con menor recorrido y carga, o evita el ejercicio hasta recibir orientación." },
    { words: ["muñeca", "codo"], group: ["brazo", "pecho"], movement: ["flexión", "press", "curl"], alternative: "Busca una posición neutra y sin dolor o elige una alternativa indicada por un profesional." }
  ];
  const match = areas.find((area) => area.words.some((word) => text.includes(word)) &&
    (area.group.some((word) => movement.includes(word)) || area.movement.some((word) => movement.includes(word))));
  return match ? `Precaución: podría exigir la zona que mencionaste. ${match.alternative}` : "";
}

export function trainingPrescription(profile, exercise) {
  const age = Number(profile?.age || 0);
  if (age > 0 && age < 18) return { sets: 2, reps: 10, rest: 90, note: "Con supervisión adulta o de un entrenador. No busques cargas máximas." };
  const level = profile?.level || "Principiante";
  const goal = profile?.goal || "Bienestar";
  const sets = level === "Principiante" ? 2 : level === "Intermedio" ? 3 : 4;
  const reps = goal === "Fuerza" ? 6 : goal === "Resistencia" ? 15 : 10;
  return { sets, reps, rest: goal === "Fuerza" ? 120 : 75, note: `${sets} series · ${reps} repeticiones orientativas` };
}
