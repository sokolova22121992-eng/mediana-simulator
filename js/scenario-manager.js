
// ============================================
// MEDIANA D500 — SCENARIO MANAGER
// Бібліотека клінічних сценаріїв
// ============================================

const scenarios = [
  {
    id: 1,
    patient: "чоловік 56 років.",
    reason: "привід до виклику біль в грудній клітці з іррадіацією в нижню щелепу.",
    observations: [
      "В - підйомів грудної клітки нема;",
      "В - видимі шкірні покриви ціанотичні;",
      "В - на ваш прихід не зреагував."
    ]
  },
  {
    id: 2,
    patient: "Жінка, 68 років",
    reason: "раптова втрата свідомості вдома.",
    observations: [
      "В — лежить на підлозі, самостійно не рухається.",
      "В — на звертання не реагує.",
      "В — нормального дихання немає."
    ]
  },
  {
    id: 3,
    patient: "Чоловік, 45 років",
    reason: "раптове погіршення самопочуття, виражена задишка.",
    observations: [
      "В — пацієнт на прихід не зреагував.",
      "В — підйомів грудної клітки немає.",
      "В — шкірні покриви бліді, з ціанотичним відтінком."
    ]
  },
  {
    id: 4,
    patient: "Чоловік, 72 роки",
    reason: "лежить на вулиці.",
    observations: [
      "В — не зреагував на появу бригади.",
      "В — підйомів грудної клітки немає.",
      "В — видимі шкірні покриви бліді."
    ]
  },
  {
    id: 5,
    patient: "Жінка, 22 роки",
    reason: "невідомий стан/невідома причина",
    observations: [
      "В — на звертання не реагує.",
      "В — видимих підйомів грудної клітки немає.",
      "В — шкірні покриви ціанотичні."
    ]
  },
  {
    id: 6,
    patient: "Чоловік, 63 роки",
    reason: "раптова втрата свідомості на робочому місці.",
    observations: [
      "В — пацієнт лежить на спині, на ваш прихід не зреагував.",
      "В — шкірні покриви бліді.",
      "В — пацієнт широко відкриває рот ніби хоче захопити повітря, підйому грудної клітки немає."
    ]
  },
  {
    id: 7,
    patient: "Жінка, 74 роки",
    reason: "родичі повідомляють, що пацієнтка раптово перестала відповідати.",
    observations: [
      "В — не зреагувала на ваш прихід.",
      "В — немає підйомів грудної клітки.",
      "В — шкірні покриви бліді."
    ]
  },
  {
    id: 8,
    patient: "Чоловік, 38 років",
    reason: "раптова втрата свідомості під час марафону з бігу.",
    observations: [
      "В — на прихід не зреагував.",
      "В — підйомів грудної клітки немає",
      "В —  шкірні покриви бліді"
    ]
  },
  {
    id: 9,
    patient: "Чоловік, 81 рік",
    reason: "пацієнт з відомим конкретним діагнозом. Підвищення АТ.",
    observations: [
      "В —  пацієнт лежить на ліжку на прихід не зреагував.",
      "В — відутні підйоми грудної клітки.",
      "В — шкірні покриви бліді."
    ]
  },
  {
    id: 10,
    patient: "Жінка, 52 роки",
    reason: "Підозра на ГПМК",
    observations: [
      "В — на прихід не зреагувала.",
      "В — підйоми грудної клітки відсутні.",
      "В — видимі шкірні покриви бліді."
    ]
  }
];

// ============================================
// ЗБЕРЕЖЕННЯ СТАНУ
// ============================================

const STORAGE_KEY = "mediana-scenario-manager-v1";

let callNumber = 0;
let scenarioDeck = [];
let scenarioPosition = 0;

// Перемішування бібліотеки
function shuffleScenarios() {
  scenarioDeck = [...scenarios];

  for (let i = scenarioDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [scenarioDeck[i], scenarioDeck[j]] =
      [scenarioDeck[j], scenarioDeck[i]];
  }

  scenarioPosition = 0;
}

// Збереження стану
function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      callNumber,
      scenarioIds: scenarioDeck.map(item => item.id),
      scenarioPosition
    })
  );
}

// Відновлення стану
function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    shuffleScenarios();
    saveState();
    return;
  }

  try {
    const state = JSON.parse(saved);

    const validIds =
      Array.isArray(state.scenarioIds) &&
      state.scenarioIds.length === scenarios.length &&
      new Set(state.scenarioIds).size === scenarios.length &&
      state.scenarioIds.every(id =>
        scenarios.some(item => item.id === id)
      );

    if (
      !validIds ||
      !Number.isInteger(state.callNumber) ||
      state.callNumber < 0 ||
      !Number.isInteger(state.scenarioPosition) ||
      state.scenarioPosition < 0 ||
      state.scenarioPosition > scenarios.length
    ) {
      throw new Error("Некоректний стан бібліотеки");
    }

    callNumber = state.callNumber;

    scenarioDeck = state.scenarioIds.map(id =>
      scenarios.find(item => item.id === id)
    );

    scenarioPosition = state.scenarioPosition;

  } catch (error) {
    callNumber = 0;
    shuffleScenarios();
    saveState();
  }
}

// Отримання наступного виклику
function getNextScenario() {
  if (scenarioPosition >= scenarioDeck.length) {
    shuffleScenarios();
  }

  const scenario = scenarioDeck[scenarioPosition];

  scenarioPosition++;
  callNumber++;

  saveState();

  return {
    callNumber,
    scenario
  };
}

// Ініціалізація
loadState();

export {
  getNextScenario
};
