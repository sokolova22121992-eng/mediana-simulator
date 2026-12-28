// js/training.js
// MEDIANA D500 — навчальний модуль
// Початковий екран: тільки кнопка «ОЦІНИТИ РИТМ».

const RHYTHMS = [
  { id: "vf_coarse", category: "vf", label: "Фібриляція шлуночків" },
  { id: "vt_monomorphic", category: "vt", label: "Шлуночкова тахікардія" },
  { id: "sinus", category: "sinus", label: "Синусовий ритм" },
  { id: "asystole", category: "asystole", label: "Асистолія" }
];

const RHYTHM_LABELS = {
  vf: "Фібриляція шлуночків",
  vt: "Шлуночкова тахікардія",
  sinus: "Синусовий ритм",
  asystole: "Асистолія"
};

export function createTraining({
  container,
  deviceWrap,
  ecgRhythms,
  getRuntimeSeconds = () => 0,
  getSelectedEnergy = () => null,
  getDeviceState = () => null,
  isManualMode = state =>
    Boolean(state?.power && (
      state?.mode === "manual" ||
      state?.mode === "MANUAL"
    )),
  onDeviceAction = () => {},
  onRhythmChange = () => {},
  onTrainingComplete = () => {},
  getScenario = () => null
} = {}) {

  if (!container) {
    throw new Error("createTraining: не передано container");
  }

  let active = false;
  let stage = "idle";

  let currentRhythm = null;
  let rhythmDeck = [];
  let rhythmDeckPosition = 0;

  let round = 0;
  let targetEnergy = 150;

  let actions = [];
  let errors = [];
  let completedRounds = [];
  let roundActions = [];

 let scenario = null;
let roundStartedAt = 0;
let peaCprStartedAt = null;

  let shockCount = 0;
  let currentEnergyConfirmed = false;
  let currentChargeCompleted = false;

  let gelApplied = false;
  let oxygenMovedAway = false;
  let finalSafetyConfirmed = false;

  let ivEstablished = false;
  let lastAdrenalineAt = null;
let pendingAdrenalineRhythm = null;
  const now = () =>
    Math.max(0, Number(getRuntimeSeconds()) || 0);

  function ensureStyles() {
    if (document.getElementById("mediana-training-styles")) return;

    const style = document.createElement("style");
    style.id = "mediana-training-styles";

    style.textContent = `
      .training-rhythm-screen {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 22px;
        min-height: 300px;
        padding: 24px;
      }

      .training-button-rhythm {
        width: min(100%, 560px);
        min-height: 112px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 18px;
        border: 2px solid #41677f;
        border-radius: 18px;
        background: #17364b;
        color: #f4f8fb;
        font-size: clamp(20px, 2vw, 28px);
        font-weight: 800;
        letter-spacing: .04em;
        cursor: pointer;
        transition: .2s ease;
      }

      .training-button-rhythm-ready {
        color: #062414;
        background: #35d879;
        border-color: #8affb6;
        box-shadow:
          0 0 0 3px #35d87933,
          0 0 28px #35d87999;
        animation: mediana-rhythm-pulse 1.35s ease-in-out infinite;
      }

      .training-button-rhythm-ready:hover {
        background: #55e991;
      }

      .training-rhythm-icon {
        font-size: 36px;
      }

      .training-rhythm-status {
        color: #c5d5e0;
        text-align: center;
        font-size: 16px;
        line-height: 1.5;
      }

      .training-content {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      .training-options,
      .training-action-list {
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }

      .training-button {
        padding: 14px 18px;
        border: 1px solid #41677f;
        border-radius: 10px;
        background: #17364b;
        color: #fff;
        font-size: 16px;
        font-weight: 700;
        cursor: pointer;
      }

      .training-button:hover {
        background: #24516c;
      }
.training-button-completed {
  background: #35d879 !important;
  color: #062414 !important;
  border: 1px solid #8affb6 !important;
  box-shadow:
    0 0 0 2px #35d87933,
    0 0 18px #35d87999 !important;
}
.training-button-alert {
  background: #e53945 !important;
  color: #ffffff !important;
  border: 1px solid #ff7b83 !important;
  box-shadow:
    0 0 0 2px #e5394533,
    0 0 18px #ff394999 !important;
}

      .training-feedback {
        padding: 14px;
        border-radius: 10px;
        line-height: 1.5;
      }
.training-interval-error {
  background: #5a2025 !important;
  border: 2px solid #ff4d4f !important;
  box-shadow: 0 0 0 3px #ff4d4f55, 0 0 28px #ff4d4f99 !important;
}

.training-interval-correct {
  background: #17452f !important;
  border: 2px solid #35d879 !important;
  box-shadow: 0 0 0 3px #35d87955, 0 0 28px #35d87999 !important;
}
      .training-feedback-warning {
        background: #49351b;
        color: #ffe0a3;
      }

      .training-feedback-success {
        background: #173e2a;
        color: #a8f5c2;
      }

      .training-instruction {
        padding: 18px;
        border-radius: 12px;
        background: #172b3a;
        color: #f2f7fb;
        line-height: 1.6;
      }

      .training-pulse-message {
        padding: 20px;
        border: 1px solid #4a7189;
        border-radius: 12px;
        background: #172b3a;
        color: #f2f7fb;
        font-size: 18px;
        line-height: 1.55;
      }

      @keyframes mediana-rhythm-pulse {
        0%, 100% {
          box-shadow: 0 0 0 2px #35d87922, 0 0 12px #35d87955;
        }
        50% {
          box-shadow: 0 0 0 6px #35d87944, 0 0 30px #35d879bb;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .training-button-rhythm-ready {
          animation: none;
        }
      }
    `;

    document.head.append(style);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function render(content) {
    container.innerHTML = `
      <section class="training-panel">
        ${content}
      </section>
    `;
  }

 function shell(title, description, content, titleStyle = "") {
  return `
    <div class="training-header">
      <div class="training-title" style="${titleStyle}">${escapeHtml(title)}</div>
        ${description
          ? `<div class="training-description">${escapeHtml(description)}</div>`
          : ""}
      </div>
      <div class="training-content">
        ${content}
      </div>
    `;
  }

  function button(action, label, extra = "") {
    return `
      <button
        type="button"
        class="training-button ${extra}"
        data-training-action="${escapeHtml(action)}">
        ${escapeHtml(label)}
      </button>
    `;
  }

  function showHint(message) {
    let feedback = container.querySelector(".training-feedback");

    if (!feedback) {
      feedback = document.createElement("div");
      feedback.className = "training-feedback";
      container.querySelector(".training-content")?.append(feedback);
    }

    feedback.className =
      "training-feedback training-feedback-warning";

    feedback.textContent = message;
  }

  function showSuccess(message) {
    let feedback = container.querySelector(".training-feedback");

    if (!feedback) {
      feedback = document.createElement("div");
      feedback.className = "training-feedback";
      container.querySelector(".training-content")?.append(feedback);
    }

    feedback.className =
      "training-feedback training-feedback-success";

    feedback.textContent = message;
  }

  function record(action, correct = true, details = {}) {
    const entry = {
      time: now(),
      round,
      action,
      correct,
      details
    };

    actions.push(entry);
    roundActions.push(entry);

    if (!correct) {
      errors.push(entry);
    }

    return entry;
  }

  function shuffle(items) {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  }

  function nextRhythm() {
    if (rhythmDeckPosition >= rhythmDeck.length) {
      rhythmDeck = shuffle(RHYTHMS);
      rhythmDeckPosition = 0;
    }

    return { ...rhythmDeck[rhythmDeckPosition++] };
  }

  // --------------------------------------------------
  // ПОЧАТКОВИЙ ЕКРАН — ТІЛЬКИ ОДНА КНОПКА
  // --------------------------------------------------

 

function renderPowerPrompt() {
  stage = "waiting-device-power";

  render(shell(
    "ОЦІНКА РИТМУ",
    "",
    `
      <div
        class="training-rhythm-screen"
        style="
          display:flex;
          flex-direction:column;
          align-items:center;
          gap:14px;
          padding:12px 0;
        ">

        <button
          type="button"
          class="training-button training-button-rhythm"
          data-training-action="request-rhythm-assessment"
          style="
           width:360px !important;
max-width:100% !important;
min-width:0 !important;
height:62px !important;
min-height:62px !important;
            padding:12px 22px;
            display:flex;
            align-items:center;
            justify-content:center;
            gap:15px;
            border-radius:12px;
            font-size:17px;
            white-space:nowrap;
          ">

          <svg
            width="22"
            height="28"
            viewBox="0 0 32 40"
            aria-hidden="true"
            style="width:22px !important;height:28px !important;min-width:22px;max-width:22px;min-height:28px;max-height:28px;flex:0 0 22px;"

            <path
              d="M19 2 L6 22 H15 L12 38 L27 15 H18 Z"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"/>
          </svg>

          <span style="white-space:nowrap;">
            ОЦІНИТИ РИТМ
          </span>
        </button>

        <div
          class="training-rhythm-status"
          aria-live="polite"
          style="
            max-width:360px;
            font-size:13px;
            text-align:center;
            line-height:1.4;
          ">
          Спершу увімкніть дефібрилятор у ручний режим.
        </div>
      </div>
    `
  ));

  updateRhythmButton(getDeviceState());
}

  function updateRhythmButton(state) {
    const buttonElement = container.querySelector(
      '[data-training-action="request-rhythm-assessment"]'
    );

    const statusElement = container.querySelector(
      ".training-rhythm-status"
    );

    if (!buttonElement || !statusElement) return false;

    const ready = Boolean(
      state?.power && isManualMode(state)
    );

    buttonElement.classList.toggle(
      "training-button-rhythm-ready",
      ready
    );

    statusElement.textContent = ready
      ? "Ручний режим активний. Можна оцінити ритм."
      : "Спершу увімкніть дефібрилятор у ручний режим.";

    return ready;
  }

  function handleDeviceState(state = getDeviceState()) {
    if (!active || stage !== "waiting-device-power") {
      return false;
    }

    return updateRhythmButton(state);
  }

  function requestRhythmAssessment() {
    const state = getDeviceState();

    if (!state?.power || !isManualMode(state)) {
      showHint(
        "Спершу увімкніть дефібрилятор у ручний режим."
      );

      updateRhythmButton(state);
      return false;
    }

    beginRhythmAssessment();
    return true;
  }

  // --------------------------------------------------
  // ОЦІНКА ТА РОЗПІЗНАВАННЯ РИТМУ
  // --------------------------------------------------

  function beginRhythmAssessment() {
    if (!active) return;

    stage = "rhythm-assessment";

    currentRhythm = nextRhythm();

    round += 1;
    targetEnergy = 150;
    roundStartedAt = now();
    roundActions = [];

    currentEnergyConfirmed = false;
    currentChargeCompleted = false;

    gelApplied = false;
    oxygenMovedAway = false;
    finalSafetyConfirmed = false;

    onRhythmChange(currentRhythm.id);

    record("rhythm-displayed", true, {
      rhythm: currentRhythm.id
    });

    renderRhythm();
  }

  function renderRhythm() {
  stage = "rhythm";

  const options = Object.entries(RHYTHM_LABELS)
    .map(([key, label]) =>
      button(`rhythm-answer-${key}`, label)
    )
    .join("");

  render(shell(
    `РОЗПІЗНАВАННЯ РИТМУ — ЦИКЛ ${round}`,
    "Оцініть ритм на екрані дефібрилятора.",
    `
      <div class="training-instruction" style="
        padding:10px 14px;
        font-size:13px;
        line-height:1.35;
      ">
        Визначте ритм на екрані дефібрилятора
        та оберіть відповідний варіант.
      </div>

      <div class="training-options" style="gap:7px;">
        ${options}
      </div>
    `
  ));

  container.querySelectorAll(".training-options .training-button")
    .forEach(button => {
      button.style.minHeight = "42px";
      button.style.padding = "8px 12px";
      button.style.fontSize = "14px";
    });
}
 function handleRhythmAnswer(category) {
  if (!currentRhythm) return;

  if (category !== currentRhythm.category) {
    record("rhythm-recognition", false, {
      selected: category,
      expected: currentRhythm.category
    });

    const descriptions = {
      vf:
        "Визначається хаотична, нерегулярна електрична активність із хвилями різної форми, амплітуди та тривалості. Зубці P, комплекси QRS і зубці T не диференціюються. Визначити частоту серцевих скорочень та регулярність ритму неможливо",

     vt:
  "На екрані дефібрилятора: регулярний ритм із широкими деформованими комплексами QRS (≥ 0,12 с).",

      sinus:
        "На екрані дефібрилятора: організовані комплекси P–QRS–T.",

      asystole:
        "На екрані дефібрилятора: відсутня електрична активность шлуночків. Комплекси Р та QRS не реєструються."
    };

   showHint(
  `${descriptions[currentRhythm.category]} Зазначте, будь ласка, варіант такого ритму.`
);

const feedback = container.querySelector(".training-feedback");

if (feedback) {
  feedback.style.padding = "7px 11px";
  feedback.style.marginTop = "6px";
  feedback.style.fontSize = "12px";
  feedback.style.lineHeight = "1.25";
  feedback.style.borderRadius = "8px";
}

    return;
  }

  record("rhythm-recognition", true, {
    recognized: category
  });

  confirmRhythmAssessment();
}
  
function confirmRhythmAssessment() {
  if (!currentRhythm) return;

  if (currentRhythm.category === "vf") {
    renderDefibRhythmQuestion();
    return;
  }

  if (currentRhythm.category === "vt") {
    renderVtImmediateAction();
    return;
  }

  if (currentRhythm.category === "sinus") {
    renderSinusImmediateAction();
    return;
  }

  // Асистолія — окрема нешокова гілка
record("asystole-recognized", true, {
  rhythm: "asystole"
});

renderAsystoleExplanation();
}
// ======================================
// ФІБРИЛЯЦІЯ ШЛУНОЧКІВ — НАСТУПНА ДІЯ
// ======================================

function renderDefibRhythmQuestion() {
  stage = "defib-rhythm-question";

  render(shell(
    "ФІБРИЛЯЦІЯ ШЛУНОЧКІВ",
    "Яка наступна дія?",
    `
      <div class="training-options defib-options">
        ${button("defib-answer-pulse", "ПЕРЕВІРКА ПУЛЬСУ")}
        ${button("defib-answer-shock", "ДЕФІБРИЛЯЦІЯ")}
        ${button("defib-answer-amiodarone", "АМІОДАРОН")}
        ${button("defib-answer-adrenaline", "АДРЕНАЛІН")}
      </div>
    `
  ));

  const panel = container.querySelector(".training-panel");
  const header = container.querySelector(".training-header");
  const options = container.querySelector(".defib-options");

  if (panel) {
    panel.style.padding = "10px 14px";
  }

  if (header) {
    header.style.marginBottom = "8px";
    header.style.paddingBottom = "8px";
  }

  if (options) {
    options.style.gap = "7px";

    options.querySelectorAll(".training-button").forEach(button => {
      button.style.minHeight = "52px";
      button.style.padding = "9px 14px";
      button.style.fontSize = "14px";
    });
  }
}

function handleDefibRhythmAnswer(answer) {
  if (stage !== "defib-rhythm-question") return;

  // При ФШ пульс не перевіряють
  if (answer === "pulse") {
    showHint(
      "При фібриляції шлуночків пульс на центральних артеріях не перевіряють, оскільки хаотична електрична активність шлуночків не забезпечує ефективного серцевого викиду та формування пульсової хвилі."
    );

    const feedback = container.querySelector(".training-feedback");

    if (feedback) {
      feedback.style.padding = "8px 12px";
      feedback.style.marginTop = "7px";
      feedback.style.fontSize = "13px";
      feedback.style.lineHeight = "1.3";
      feedback.style.borderRadius = "8px";
    }

    return;
  }

  // Правильна дія — дефібриляція
  if (answer === "shock") {
    record("defib-next-step", true, {
      rhythm: "vf",
      selected: "shock"
    });

    renderDefibPreparation();
    return;
  }

  // Медикаменти не є наступною дією перед першим розрядом
  record("defib-next-step", false, {
    rhythm: "vf",
    selected: answer,
    expected: "shock"
  });

  showHint(
    "Медикаменти не є першочерговою дією при фібриляції шлуночків."
  );
}
  // ======================================
// СИНУСОВИЙ РИТМ — ПЕРЕВІРКА ПУЛЬСУ
// ======================================

function renderSinusImmediateAction() {
  stage = "sinus-immediate-action";

  render(shell(
    "ОРГАНІЗОВАНИЙ РИТМ",
    "НАСТУПНА ДІЯ?",
    `
      <div class="training-options">
        ${button("sinus-action-iv", "ВСТАНОВИТИ В/В ДОСТУП")}
        ${button("sinus-action-adrenaline", "АДРЕНАЛІН 1 МГ")}
        ${button("sinus-action-pulse", "ПЕРЕВІРИТИ ПУЛЬС НА ЦЕНТРАЛЬНІЙ АРТЕРІЇ")}
        ${button("sinus-action-defibrillation", "ДЕФІБРИЛЯЦІЯ")}
      </div>
    `
  ));
}

function handleSinusImmediateAction(action) {
  if (action !== "pulse") {
    record("sinus-immediate-action", false, {
      selected: action,
      expected: "pulse"
    });

          showHint(
      "Організований ритм — це впорядкована електрична активність серця, яка потенційно може забезпечувати ефективні скорочення міокарда та серцевий викид. Сам вигляд організованого ритму не дозволяє визначити, що відбулось відновлення спонтанного кровообігу. Яка дія повинна бути найшвидше виконана?"
    );

    const feedback = container.querySelector(".training-feedback");

    if (feedback) {
      feedback.style.padding = "7px 11px";
      feedback.style.marginTop = "6px";
      feedback.style.fontSize = "12px";
      feedback.style.lineHeight = "1.25";
      feedback.style.borderRadius = "8px";
    }

    return;
    return;
  }

  record("sinus-pulse-assessment", true);

  renderPeaExplanation();
}
// ======================================
// АСИСТОЛІЯ — ІНФОРМАЦІЙНИЙ ЕКРАН
// ======================================

function renderAsystoleExplanation() {
  stage = "asystole-next-action";

  render(shell(
    "АСИСТОЛІЯ",
    "",
    `
      <div class="training-instruction asystole-info">
        <div>
          Асистолія — відсутність визначуваної
          електричної активності шлуночків.
        </div>

        <strong>
          Негайно продовжуйте СЛР: компресії
          грудної клітки та вентиляція мішком.
        </strong>
      </div>

      <div class="training-instruction asystole-question">
        ЯКА НАСТУПНА ДІЯ?
      </div>

      <div class="training-options asystole-options">
        ${button("asystole-answer-pulse", "ПЕРЕВІРИТИ ЦЕНТРАЛЬНИЙ ПУЛЬС")}
        ${button("asystole-answer-defibrillation", "ДЕФІБРИЛЯЦІЯ")}
        ${button("asystole-answer-iv-adrenaline", "В/В ДОСТУП + АДРЕНАЛІН 1 МГ")}
        ${button("asystole-answer-amiodarone", "АМІОДАРОН 300 МГ")}
      </div>
    `
  ));

  const panel = container.querySelector(".training-panel");
  const header = container.querySelector(".training-header");
  const info = container.querySelector(".asystole-info");
  const question = container.querySelector(".asystole-question");
  const options = container.querySelector(".asystole-options");

  if (panel) panel.style.padding = "6px 12px";

  if (header) {
    header.style.marginBottom = "5px";
    header.style.paddingBottom = "5px";
  }

  if (info) {
    info.style.padding = "7px 11px";
    info.style.fontSize = "12px";
    info.style.lineHeight = "1.25";
    info.style.display = "grid";
    info.style.gap = "5px";
  }

  if (question) {
    question.style.padding = "6px 11px";
    question.style.margin = "5px 0";
    question.style.fontSize = "12px";
    question.style.lineHeight = "1.2";
    question.style.fontWeight = "900";
  }

  if (options) {
    options.style.gap = "5px";

    options.querySelectorAll(".training-button").forEach(button => {
      button.style.minHeight = "34px";
      button.style.padding = "5px 10px";
      button.style.fontSize = "11px";
    });
  }
}
// ======================================
// АСИСТОЛІЯ — НАСТУПНА ДІЯ
// ======================================

function renderAsystoleNextAction() {
  stage = "asystole-next-action";

  render(shell(
    "АСИСТОЛІЯ",
    "Що потрібно робити наступним кроком?",
    `
      <div class="training-options">
        ${button("asystole-answer-iv-adrenaline", "В/В ДОСТУП ТА АДРЕНАЛІН 1 МГ")}
        ${button("asystole-answer-defibrillation", "ДЕФІБРИЛЯЦІЯ")}
        ${button("asystole-answer-cardioversion", "КАРДІОВЕРСІЯ")}
        ${button("asystole-answer-amiodarone", "АМІОДАРОН 300 МГ")}
      </div>
    `
  ));
}
// ======================================
// ПЕРЕВІРКА ІНТЕРВАЛУ ПОВТОРНОГО АДРЕНАЛІНУ
// ======================================

function renderAdrenalineIntervalQuestion(rhythm) {
  stage = "adrenaline-interval-check";

  render(shell(
    "ПОВТОРНЕ ВВЕДЕННЯ АДРЕНАЛІНУ",
    "",
    `
      <div class="training-instruction">
        Адреналін 1 мг було введено.
        Який інтервал повторного введення адреналіну 1 мг в/в?
      </div>

      <div class="training-options">
        ${button("adrenaline-interval-1", "1–2 хвилини")}
        ${button("adrenaline-interval-3", "3–5 хвилин")}
        ${button("adrenaline-interval-6", "6–8 хвилин")}
        ${button("adrenaline-interval-10", "10 хвилин")}
      </div>
    `
  ));

  // Зберігаємо тип ритму для повернення до відповідного циклу СЛР.
  pendingAdrenalineRhythm = rhythm;
}

function handleAdrenalineIntervalAnswer(answer) {
  if (stage !== "adrenaline-interval-check") return;

  const correct = answer === "3";

  record("adrenaline-interval", correct, {
    selected: answer,
    expected: "3",
    rhythm: pendingAdrenalineRhythm
  });

  const buttons = container.querySelectorAll(
    '[data-training-action^="adrenaline-interval-"]'
  );

  const selectedButton = container.querySelector(
    `[data-training-action="adrenaline-interval-${answer}"]`
  );

  if (!correct) {
    if (selectedButton) {
      selectedButton.classList.add("training-button-alert");
      selectedButton.disabled = true;
    }

    buttons.forEach(button => {
      if (button !== selectedButton) {
        button.disabled = true;
      }
    });

    setTimeout(() => {
      if (stage !== "adrenaline-interval-check") return;

      if (selectedButton) {
        selectedButton.classList.remove("training-button-alert");
      }

      buttons.forEach(button => {
        button.disabled = false;
      });
    }, 2000);

    return;
  }

  buttons.forEach(button => {
    button.disabled = true;
  });

  if (selectedButton) {
  selectedButton.classList.add("training-button-completed");
}

setTimeout(() => {
  if (stage !== "adrenaline-interval-check") return;

  peaCprStartedAt = now();

  if (pendingAdrenalineRhythm === "asystole") {
    renderAsystoleCprCycle();
  } else {
    renderPeaCprCycle();
  }
}, 2000);
  }
 function handleAsystoleNextAction(answer) {
  if (stage !== "asystole-next-action") return;

  const explanations = {
    pulse:
      "При асистолії ефективного серцевого викиду немає, тому центральний пульс відсутній. Не витрачайте час на повторну перевірку пульсу. Негайно продовжуйте СЛР.",

    defibrillation:
      "Дефібриляція показана при фібриляції шлуночків та шлуночковій тахікардії без пульсу. Асистолія — недефібриляційний ритм. Розряд не усуне асистолію. Продовжуйте СЛР.",

    amiodarone:
      "Аміодарон 300 мг показаний при фібриляції шлуночків або шлуночковій тахікардії без пульсу, що зберігаються після третього розряду. При асистолії аміодарон не застосовується.",

    cardioversion:
      "Синхронізована кардіоверсія застосовується при певних тахіаритміях із пульсом. При асистолії кардіоверсія не показана."
  };

  if (answer !== "iv-adrenaline") {
    record("asystole-next-action", false, {
      selected: answer,
      expected: "iv-adrenaline"
    });

    showHint(
      explanations[answer] || "Ця дія не показана при асистолії."
    );

    return;
  }

  record("asystole-next-action", true, {
    selected: "iv-adrenaline"
  });
  // Якщо адреналін уже вводили — перевіряємо інтервал.
  if (lastAdrenalineAt !== null) {
    renderAdrenalineIntervalQuestion("asystole");
    return;
  }
  // Фіксуємо забезпечення судинного доступу.
  ivEstablished = true;
  record("iv", true);

  // Фіксуємо першу дозу адреналіну 1 мг.
  lastAdrenalineAt = now();
  record("adrenaline", true, { dose: "1 mg" });

  peaCprStartedAt = now();
  renderAsystoleCprCycle();
}
function renderAsystoleCprCycle() {
  stage = "asystole-cpr-cycle";

  render(shell(
    "ДВОХВИЛИННИЙ ЦИКЛ СЛР",
    "АСИСТОЛІЯ — НЕДЕФІБРИЛЯЦІЙНИЙ РИТМ.",
    `
      <div class="training-instruction">
        <strong>Продовжуйте СЛР протягом 2 хвилин.</strong>

        <br><br>

        Виконуйте компресії грудної клітки та вентиляцію
        за допомогою повітряного мішка.

        <br><br>

        Забезпечте судинний доступ та введіть адреналін 1 мг,
        якщо ці дії ще не виконані.

        <br><br>

        Дефібриляція не показана.
      </div>

      ${button("asystole-reassess", "ОЦІНИТИ РИТМ")}
    `
  ));
}
  
  
// ======================================
// БЕА — НАСТУПНИЙ КРОК
// ======================================

function renderPeaExplanation() {
  stage = "pea-explanation";

  record("pulse-absent", true, {
    rhythm: "sinus",
    diagnosis: "pea"
  });

  render(shell(
    "ПУЛЬС НА ЦЕНТРАЛЬНІЙ АРТЕРІЇ ВІДСУТНІЙ",
    "Організований ритм без пульсу — БЕА.",
    `
      <div class="training-instruction" style="
        padding:12px 16px;
        font-size:14px;
        line-height:1.4;
      ">
        Організована електрична активність серця
        не забезпечує ефективного скорочення серця
        та серцевого викиду, тому пульсова хвиля відсутня.

        <br><br>

         <div>
    БЕЗПУЛЬСОВА ЕЛЕКТРИЧНА АКТИВНІСТЬ
  </div>

        <br>

        <strong>
          Негайно розпочніть компресії грудної клітки
          та вентиляцію за допомогою повітряного мішка.
        </strong>
      </div>

      ${button("pea-continue", "НАСТУПНА ДІЯ")}
    `,
    "color:#ff4d4f; font-size:28px; font-weight:900;"
  ));

  container.querySelector(
    '[data-training-action="pea-continue"]'
  ).style.minHeight = "44px";
}
function renderPeaNextAction() {
  stage = "pea-next-action";

  render(shell(
    "БЕЗПУЛЬСОВА ЕЛЕКТРИЧНА АКТИВНІСТЬ",
    "Що потрібно робити наступним кроком?",
    `
      <div class="training-options pea-options">
        ${button("pea-answer-iv-adrenaline", "В/В ДОСТУП ТА АДРЕНАЛІН 1 МГ")}
        ${button("pea-answer-defibrillation", "ДЕФІБРИЛЯЦІЯ")}
        ${button("pea-answer-cardioversion", "КАРДІОВЕРСІЯ")}
        ${button("pea-answer-amiodarone", "АМІОДАРОН 300 МГ")}
      </div>
    `
  ));

  const panel = container.querySelector(".training-panel");
  const header = container.querySelector(".training-header");
  const options = container.querySelector(".pea-options");

  if (panel) {
    panel.style.padding = "10px 14px";
  }

  if (header) {
    header.style.marginBottom = "8px";
    header.style.paddingBottom = "8px";
  }

  if (options) {
    options.style.gap = "6px";

    options.querySelectorAll(".training-button").forEach(button => {
      button.style.minHeight = "42px";
      button.style.padding = "7px 12px";
      button.style.fontSize = "13px";
    });
  }
}

function handlePeaNextAction(answer) {
  if (stage !== "pea-next-action") return;

  if (answer !== "iv-adrenaline") {
    record("pea-next-action", false, {
      selected: answer,
      expected: "iv-adrenaline"
    });

    const explanations = {
      defibrillation:
        "БЕА — це недефібриляційний ритм, тому дефібриляція не показана. Продовжуйте СЛР.",

      cardioversion:
        "Кардіоверсія проводиться при певних тахіаритміях із пульсом. При БЕА вона не показана.",

      amiodarone:
        "Аміодарон застосовується при дефібриляційних ритмах. При БЕА він не показаний."
    };

    showHint(
      explanations[answer] ||
      "При БЕА необхідно забезпечити судинний доступ та ввести адреналін 1 мг."
    );

    return;
  }

  record("pea-next-action", true, {
    selected: "iv-adrenaline"
  });
  // Якщо адреналін уже вводили — перевіряємо інтервал.
  if (lastAdrenalineAt !== null) {
    renderAdrenalineIntervalQuestion("pea");
    return;
  }
  // Фіксуємо забезпечення судинного доступу.
  ivEstablished = true;
  record("iv", true);

  // Фіксуємо першу дозу адреналіну 1 мг.
  lastAdrenalineAt = now();
  record("adrenaline", true, { dose: "1 mg" });

  peaCprStartedAt = now();
  renderPeaCprCycle();
}
function renderVtImmediateAction() {
  stage = "vt-immediate-action";

  render(shell(
    "НЕГАЙНА НАСТУПНА ДІЯ",
    "Шлуночкова тахікардія.",
    `
      <div class="training-options">
        ${button("vt-action-defibrillation", "ПРОВЕСТИ ДЕФІБРИЛЯЦІЮ")}
        ${button("vt-action-check-pulse", "ПЕРЕВІРИТИ ПУЛЬС")}
        ${button("vt-action-amiodarone", "ВВЕСТИ АМІОДАРОН")}
        ${button("vt-action-adrenaline", "ВВЕСТИ АДРЕНАЛІН")}
      </div>
    `
  ));
}

function handleVtImmediateAction(action) {
  if (action !== "check-pulse") {
    record("vt-immediate-action", false, {
      selected: action,
      expected: "check-pulse"
    });

    showHint("На екрані визначається організована електрична активність серця. Оцініть, чи забезпечує вона ефективну механічну роботу серця.");
    return;
  }

  record("vt-immediate-action", true);

  renderVtPulselessAction();
}

function renderVtPulselessAction() {
  stage = "vt-pulseless-action";

  record("pulse-absent", true, {
    rhythm: "vt"
  });

  render(shell(
  "ПУЛЬС НА ЦЕНТРАЛЬНІЙ АРТЕРІЇ ВІДСУТНІЙ",
    "ШТ без пульсу. НАСТУПНА ДІЯ?",
    `
      <div class="training-options">
        ${button("vt-pulseless-shock", "ДЕФІБРИЛЯЦІЯ")}
        ${button("vt-pulseless-amiodarone", "АМІОДАРОН")}
        ${button("vt-pulseless-adrenaline", "АДРЕНАЛІН")}
      </div>
      `,
    "color:#ff4d4f; font-size:28px; font-weight:900;"
  ));
}

function handleVtPulselessAction(action) {
  if (action !== "shock") {
    record("vt-pulseless-next-step", false, {
      selected: action,
      expected: "shock"
    });

    showHint(
  "При шлуночковій тахікардії без пульсу відсутній ефективний серцевий викид. Але медикаменти не є першою лінією в лікуванні в цьому випадку."
);
    return;
  }

  record("vt-pulseless-next-step", true);

  renderDefibPreparation();
}
  // --------------------------------------------------
  // НЕШОКОВА ГІЛКА
  // --------------------------------------------------

  function requiresAdrenalineNow() {
  // Першу дозу можна ввести лише після забезпечення доступу.
  if (!ivEstablished) return false;

  // Після першої дози інтервал 4 хвилини діє
  // незалежно від поточного ритму.
  if (lastAdrenalineAt !== null) {
    return now() - lastAdrenalineAt >= 240;
  }

  // Перша доза при БЕА та асистолії.
  if (
    currentRhythm?.category === "asystole" ||
    currentRhythm?.category === "sinus"
  ) {
    return true;
  }

  // Перша доза при ФШ та ШТ без пульсу —
  // тільки після третього фактично виконаного розряду.
  if (
    currentRhythm?.category === "vf" ||
    currentRhythm?.category === "vt"
  ) {
    return shockCount >= 3;
  }

  return false;
}
  // ======================================
// БЕА — НАСТУПНА ДІЯ ТА ЦИКЛ СЛР
// ======================================

function renderPeaCprCycle() {
  stage = "pea-cpr-cycle";

  render(shell(
    "ЦИКЛ СЛР",
    "БЕА — НЕДЕФІБРИЛЯЦІЙНИЙ РИТМ.",
    `
      <div class="training-instruction">
        <strong>Продовжуйте СЛР.</strong>

        <br><br>

        Виконуйте компресії грудної клітки та вентиляцію
        за допомогою повітряного мішка.

        <br><br>

        Забезпечте судинний доступ та введіть адреналін 1 мг,
        якщо ці дії ще не виконані.

        <br><br>

        Дефібриляція не показана.
      </div>

      ${button("pea-reassess", "ОЦІНИТИ РИТМ")}
    `
  ));
}
function renderCareActions() {
  stage = "care";

  if (lastAdrenalineAt !== null) {
  const remainingSeconds = Math.max(
    0,
    240 - (now() - lastAdrenalineAt)
  );

  if (remainingSeconds > 0) {
    setTimeout(() => {
      if (active && stage === "post-shock") {
        renderPostShock();
      }
    }, remainingSeconds * 1000);
  }
}

  const elapsed = Math.max(0, now() - roundStartedAt);
  const remainingMs = Math.max(0, 120000 - elapsed);
  const twoMinutesPassed = remainingMs === 0;

  const compactButton = (action, label) =>
    button(action, label).replace(
      '<button',
      '<button style="min-height:42px;padding:8px 12px;font-size:14px;margin:3px 0;"'
    );

  if (remainingMs > 0) {
    setTimeout(() => {
      if (stage === "care") {
        renderCareActions();
      }
    }, remainingMs);
  }

  render(shell(
    "ПОДАЛЬША ДОПОМОГА",
    currentRhythm?.category === "sinus"
      ? "Організований ритм без пульсу — БЕА."
      : "Асистолія.",
    `
      <div
        class="training-instruction"
        style="padding:10px 12px;font-size:14px;line-height:1.35;margin-bottom:8px;">
        Пульс відсутній. Дефібриляція не показана.
        Продовжуйте СЛР протягом 2 хвилин,
        забезпечте доступ та шукайте оборотні причини.
      </div>

      <div
        class="training-action-list"
        style="display:flex;flex-direction:column;gap:8px;font-size:14px;">

        <div style="padding:8px 10px;">
          <strong>Внутрішньовенний / внутрішньокістковий доступ</strong>
          <p style="margin:4px 0;font-size:13px;">
            ${ivEstablished ? "Виконано" : "Не виконано"}
          </p>

          ${!ivEstablished
            ? compactButton("establish-iv", "ПІДТВЕРДИТИ ДОСТУП")
            : ""}
        </div>

       <div style="padding:8px 10px;">
  <strong>Адреналін 1 мг</strong>

  <button
    type="button"
    class="training-button ${needsAdrenaline ? "training-button-alert" : ""}"
    data-training-action="give-adrenaline"
    ${!needsAdrenaline ? "disabled" : ""}
    style="
      width:100%;
      opacity:${needsAdrenaline ? "1" : "0.5"};
      cursor:${needsAdrenaline ? "pointer" : "not-allowed"};
    ">
    ВВЕСТИ АДРЕНАЛІН 1 МГ
  </button>
</div>
      </div>

      <div style="margin-top:10px;text-align:center;">
        ${twoMinutesPassed
          ? compactButton("complete-care", "ЗАВЕРШИТИ ЦИКЛ СЛР")
          : `
            <p style="font-size:13px;color:#aebfce;">
              Завершення циклу буде доступне після 2 хвилин СЛР.
            </p>
          `}
      </div>
    `
  ));
}

 function establishIV() {
  if (ivEstablished) return;

  ivEstablished = true;
  record("iv", true);

  showSuccess("Доступ підтверджено.");

  if (
    currentRhythm?.category === "vf" ||
    currentRhythm?.category === "vt"
  ) {
    renderPostShock();
  } else {
    renderCareActions();
  }
}
 function giveAdrenaline() {
  if (!requiresAdrenalineNow()) {
    showHint("Час наступного введення адреналіну ще не настав.");
    return;
  }

  if (!ivEstablished) {
    showHint("Спочатку забезпечте внутрішньовенний або внутрішньокістковий доступ.");
    return;
  }

  const previousStage = stage;

  lastAdrenalineAt = now();

  record("adrenaline", true, {
    dose: "1 mg",
    rhythm: currentRhythm?.category,
    shockCount
  });

  showSuccess("Введення адреналіну 1 мг зафіксовано.");

  if (previousStage === "post-shock") {
    renderPostShock();
  } else if (previousStage === "pea-cpr-cycle") {
    renderPeaCprCycle();
  } else if (previousStage === "asystole-cpr-cycle") {
    renderAsystoleCprCycle();
  } else {
    renderCareActions();
  }
}

  function giveAmiodarone() {
  if (shockCount < 3) return;

  if (actions.some(item => item.action === "amiodarone-after-third-shock")) {
    return;
  }

  record("amiodarone-after-third-shock", true, {
    dose: "300 mg",
    shockCount
  });

  renderPostShock();
}
  
  function completeCare() {
  const elapsed = Math.max(0, now() - roundStartedAt);

  if (elapsed < 120000) {
    showHint("Ще не минуло 2 хвилини від початку циклу СЛР.");
    return;
  }

  completeRound();
}

  // --------------------------------------------------
  // ШОКОВА ГІЛКА
  // --------------------------------------------------

  function renderDefibPreparation() {
  stage = "defib-preparation";

  render(shell(
    "ПІДГОТОВКА ДО ДЕФІБРИЛЯЦІЇ",
    "Показане проведення дефібриляції. Підготуйте пристрій до розряду.",
    `
      <div class="training-instruction" style="
        padding:10px 14px;
        font-size:14px;
        line-height:1.4;
      ">
        Перевірте контакт електродів, кисень та безпеку.
        Виберіть енергію відповідно до налаштувань тренажера.
      </div>

      <div class="training-action-list" style="
        display:flex;
        flex-direction:column;
        gap:5px;
      ">
        ${button("apply-gel", "ВИКОРИСТАТИ ГЕЛЬ ТА ПІДТВЕРДИТИ КОНТАКТ ЕЛЕКТРОДІВ")}
        ${button("move-oxygen", "ВІДВЕСТИ КИСЕНЬ")}
        ${button("confirm-safety", "ПІДТВЕРДИТИ БЕЗПЕКУ")}
        ${button("continue-energy", "ПЕРЕЙТИ ДО ВИБОРУ ЕНЕРГІЇ")}
      </div>
    `
  ));

  container.querySelectorAll(".training-action-list .training-button")
    .forEach(button => {
     button.style.minHeight = "38px";
button.style.padding = "7px 11px";
button.style.fontSize = "12px";
    });
}
 function applyGel() {
  gelApplied = true;

  container.querySelector(
    '[data-training-action="apply-gel"]'
  )?.classList.add("training-button-completed");

  record("gel", true);
  showSuccess("Контакт електродів підтверджено.");
}

  function moveOxygen() {
  oxygenMovedAway = true;

  container.querySelector(
    '[data-training-action="move-oxygen"]'
  )?.classList.add("training-button-completed");

  record("oxygen_away", true);
  showSuccess("Кисень відведено від грудної клітки.");
}

 function confirmSafety() {
  if (!gelApplied) {
    showHint("Спочатку перевірте контакт електродів.");
    return;
  }

  if (!oxygenMovedAway) {
    showHint("Спочатку відведіть кисень від грудної клітки.");
    return;
  }

  finalSafetyConfirmed = true;

  container.querySelector(
    '[data-training-action="confirm-safety"]'
  )?.classList.add("training-button-completed");

  record("safety", true);
  showSuccess("Безпеку перед розрядом підтверджено.");
}

 function continueEnergy() {
  if (!gelApplied || !oxygenMovedAway || !finalSafetyConfirmed) {
    showHint("Спершу виконайте всі перевірки безпеки.");
    return;
  }

  stage = "energy";

  const isVF = currentRhythm?.category === "vf";

  const rhythmTitle = isVF
    ? "Фібриляція шлуночків."
    : "Шлуночкова тахікардія без пульсу.";

  const rhythmMessage = isVF
    ? "Фібриляція шлуночків потребує проведення дефібриляції."
    : "Шлуночкова тахікардія без пульсу потребує проведення дефібриляції.";

  render(shell(
    "ПІДГОТОВКА ДО РОЗРЯДУ",
    rhythmTitle,
    `
      <div class="training-instruction">
        <strong>ДЕФІБРИЛЯЦІЯ ПОКАЗАНА</strong>
        <br><br>
        ${rhythmMessage}
        <br><br>
        Виберіть та підтвердіть енергію безпосередньо
        на дефібриляторі MEDIANA D500.
      </div>
    `
  ));
}
  function confirmEnergy(value) {
    const energy = Number(value?.energy ?? value);

    if (!Number.isFinite(energy)) {
      showHint("Не вдалося визначити вибрану енергію.");
      return false;
    }

    if (energy !== targetEnergy) {
      record("wrong-energy", false, {
        selected: energy,
        expected: targetEnergy
      });

      showHint(`Потрібно вибрати ${targetEnergy} Дж.`);
      return false;
    }

    currentEnergyConfirmed = true;
    record("energy-confirmed", true, { energy });

    showSuccess(`Енергію ${energy} Дж підтверджено.`);
    return true;
  }

  function startCharge() {
    if (!currentEnergyConfirmed) {
      showHint("Спочатку підтвердіть вибрану енергію.");
      return false;
    }

    stage = "charging";
    onDeviceAction("start-charge", {
      energy: targetEnergy,
      round
    });

    return true;
  }

  function chargeCompleted() {
    if (stage !== "charging") return;

    currentChargeCompleted = true;
    record("charge-completed", true);

    stage = "ready-to-shock";

    render(shell(
      "ЗАРЯДЖАННЯ ЗАВЕРШЕНО",
      "",
      `
        <div class="training-instruction">
          Заряд готовий. Переконайтеся, що ніхто не торкається пацієнта.
        </div>

        ${button("final-safety-check", "ПЕРЕВІРИТИ БЕЗПЕКУ ТА ВИКОНАТИ РОЗРЯД")}
      `
    ));
  }

  function performShock() {
    if (!canShock()) {
      showHint("Розряд зараз недоступний. Перевірте готовність пристрою та безпеку.");
      return;
    }

    onDeviceAction("perform-shock", {
      energy: targetEnergy,
      round
    });

    showHint("Виконайте розряд фізичною кнопкою SHOCK на MEDIANA D500.");
  }
function renderPostShock() {
  stage = "post-shock";

  const needsAdrenaline = requiresAdrenalineNow();

  const amiodaroneGiven = actions.some(
    item => item.action === "amiodarone-after-third-shock"
  );

  render(shell(
    "РОЗРЯД ВИКОНАНО",
    `Виконано розрядів: ${shockCount}.`,
    `
      <div class="training-instruction">
        Продовжуйте СЛР під час двохвилинного циклу.
      </div>

      <div class="training-action-list">

        <div>
          <strong>Внутрішньовенний / внутрішньокістковий доступ</strong>
          <p style="margin:4px 0;font-size:13px;">
            ${ivEstablished ? "Виконано" : "Не виконано"}
          </p>
          ${!ivEstablished
            ? button("establish-iv", "ПІДТВЕРДИТИ ДОСТУП")
            : ""}
        </div>

        <div>
          <strong>Адреналін 1 мг</strong>
          <p style="margin:4px 0;font-size:13px;">
            ${needsAdrenaline
              ? "Пройшло 4 хвилини - показано введення."
              : lastAdrenalineAt === null
                ? "Перша доза — після третього розряду та забезпечення доступу."
                : "Наступна доза — через 4 хвилини після попередньої."}
          </p>

          ${needsAdrenaline
            ? button("give-adrenaline", "ВВЕСТИ АДРЕНАЛІН 1 МГ")
            : ""}
        </div>

        <div>
          <button
            type="button"
            class="training-button ${amiodaroneGiven ? "training-button-completed" : ""}"
            data-training-action="give-amiodarone"
            ${shockCount < 3 || amiodaroneGiven ? "disabled" : ""}
            style="
              width:100%;
              opacity:${shockCount < 3 && !amiodaroneGiven ? "0.5" : "1"};
              cursor:${shockCount < 3 || amiodaroneGiven ? "not-allowed" : "pointer"};
            ">
            АМІОДАРОН 300 МГ
          </button>

          <p style="margin:4px 0;font-size:13px;">
            Перша доза — після третього розряду.
          </p>
        </div>

      </div>

      ${button("reassess-rhythm", "ОЦІНИТИ РИТМ")}
    `
  ));
}

function renderFifthShockQuestion() {
  stage = "fifth-shock-question";

  render(shell(
    "РОЗРЯД ВИКОНАНО",
    "Виконано розрядів: 5",
    `
      <div class="training-instruction fifth-shock-question">
        Після п'ятого розряду. ЯКА ВАША НАСТУПНА ДІЯ?
      </div>

      <div class="training-options fifth-shock-options">
        ${button("fifth-shock-amiodarone-150", "АМІОДАРОН 150 МГ В/В")}
        ${button("fifth-shock-amiodarone-300", "АМІОДАРОН 300 МГ В/В")}
        ${button("fifth-shock-adrenaline-2", "АДРЕНАЛІН 2 МГ В/В")}
        ${button("fifth-shock-cpr-only", "ПРОДОВЖИТИ СЛР БЕЗ ВВЕДЕННЯ ПРЕПАРАТІВ")}
      </div>
    `
  ));

  const panel = container.querySelector(".training-panel");
  const header = container.querySelector(".training-header");
  const question = container.querySelector(".fifth-shock-question");
  const options = container.querySelector(".fifth-shock-options");

  if (panel) panel.style.padding = "8px 12px";

  if (header) {
    header.style.marginBottom = "6px";
    header.style.paddingBottom = "6px";
  }

  if (question) {
    question.style.padding = "9px 12px";
    question.style.margin = "4px 0";
    question.style.fontSize = "13px";
    question.style.lineHeight = "1.3";
  }

  if (options) {
    options.style.gap = "6px";

    options.querySelectorAll(".training-button").forEach(button => {
      button.style.minHeight = "38px";
      button.style.padding = "7px 11px";
      button.style.fontSize = "13px";
      button.style.lineHeight = "1.25";
    });
  }
}

  function renderMaximumAmiodaroneQuestion() {
  stage = "maximum-amiodarone-question";

  render(shell(
    "АМІОДАРОН",
    "ЯКА МАКСИМАЛЬНА СУМАРНА ДОЗА ПІД ЧАС СЛР?",
    `
      <div class="training-options maximum-amiodarone-options">
        ${button("maximum-amiodarone-300", "300 МГ")}
        ${button("maximum-amiodarone-450", "450 МГ")}
        ${button("maximum-amiodarone-600", "600 МГ")}
        ${button("maximum-amiodarone-900", "900 МГ")}
      </div>
    `
  ));

  const panel = container.querySelector(".training-panel");
  const header = container.querySelector(".training-header");
  const options = container.querySelector(".maximum-amiodarone-options");

  if (panel) panel.style.padding = "8px 12px";

  if (header) {
    header.style.marginBottom = "6px";
    header.style.paddingBottom = "6px";
  }

  if (options) {
    options.style.gap = "6px";

    options.querySelectorAll(".training-button").forEach(button => {
      button.style.minHeight = "38px";
      button.style.padding = "7px 11px";
      button.style.fontSize = "13px";
    });
  }
}
  
function handleFifthShockAnswer(answer) {
  if (stage !== "fifth-shock-question") return;

  const correct = answer === "amiodarone-150";

  const hints = {
    "amiodarone-300":
      "Зверніть увагу на кількість уже виконаних розрядів.",

    "adrenaline-2":
      "Разова доза адреналіну для дорослого — 1 мг. Перегляньте дозування.",

    "cpr-only":
      "При рефрактерному дефібриляційному ритмі важлива медикаментозна підтримка."
  };

  const buttons = container.querySelectorAll(
    '[data-training-action^="fifth-shock-"]'
  );

  const selectedButton = container.querySelector(
    `[data-training-action="fifth-shock-${answer}"]`
  );

  if (!correct) {
    record("fifth-shock-next-action", false, {
      selected: answer,
      expected: "amiodarone-150"
    });

    selectedButton?.classList.add("training-button-alert");
    buttons.forEach(button => button.disabled = true);

    showHint(hints[answer]);

    setTimeout(() => {
      if (stage !== "fifth-shock-question") return;

      selectedButton?.classList.remove("training-button-alert");
      buttons.forEach(button => button.disabled = false);
      container.querySelector(".training-feedback")?.remove();
    }, 2000);

    return;
  }

  record("fifth-shock-next-action", true, {
    selected: "amiodarone-150",
    dose: "150 mg",
    shockCount
  });

  buttons.forEach(button => button.disabled = true);
  selectedButton?.classList.add("training-button-completed");

  setTimeout(() => {
    if (stage !== "fifth-shock-question") return;
    renderMaximumAmiodaroneQuestion();
  }, 2000);
}


function handleMaximumAmiodaroneAnswer(answer) {
  if (stage !== "maximum-amiodarone-question") return;

  const correct = answer === "450";

  const buttons = container.querySelectorAll(
    '[data-training-action^="maximum-amiodarone-"]'
  );

  const selectedButton = container.querySelector(
    `[data-training-action="maximum-amiodarone-${answer}"]`
  );

  record("maximum-amiodarone-total-dose", correct, {
    selected: answer,
    expected: "450",
    totalDose: correct ? "450 mg" : null
  });

  buttons.forEach(button => {
    button.disabled = true;
  });

  if (!correct) {
    selectedButton?.classList.add("training-button-alert");

    setTimeout(() => {
      if (stage !== "maximum-amiodarone-question") return;

      selectedButton?.classList.remove("training-button-alert");

      buttons.forEach(button => {
        button.disabled = false;
      });
    }, 2000);

    return;
  }

  selectedButton?.classList.add("training-button-completed");

  setTimeout(() => {
    if (stage !== "maximum-amiodarone-question") return;

    render(shell(
      "ДІЮ ВИКОНАНО",
      "",
      `
        <div class="training-feedback training-feedback-success">
          Правильно. Максимальна сумарна доза аміодарону під час СЛР — 450 мг.
        </div>

        ${button("reassess-rhythm", "ОЦІНИТИ РИТМ")}
      `
    ));
  }, 2000);
}
function shockCompleted() {
  if (!active) return;

  shockCount += 1;

  record("shock-completed", true, {
    energy: targetEnergy,
    shockCount
  });

  if (shockCount === 5) {
    renderFifthShockQuestion();
    return;
  }

  renderPostShock();
}
  // --------------------------------------------------
  // ЗАВЕРШЕННЯ ТА ПОВТОРНА ОЦІНКА
  // --------------------------------------------------

  function completeRound() {
    completedRounds.push({
      round,
      rhythm: currentRhythm?.category,
      rhythmLabel: RHYTHM_LABELS[currentRhythm?.category],
      actions: [...roundActions],
      duration: Math.max(0, now() - roundStartedAt),
      shockCount
    });

    stage = "round-completed";

    render(shell(
      "ЦИКЛ ЗАВЕРШЕНО",
      `Ритм: ${RHYTHM_LABELS[currentRhythm?.category] || "невідомий"}.`,
      `
        <div class="training-instruction">
          Цикл СЛР завершено. Переходьте до повторної оцінки ритму.
        </div>

        ${button("reassess-rhythm", "ПОВТОРНО ОЦІНИТИ РИТМ")}
      `
    ));
  }

  function reassess() {
  beginRhythmAssessment();
}

  // --------------------------------------------------
  // ЗВІТ
  // --------------------------------------------------

  function getReport() {
    return {
      scenario,
      totalTime: now(),
      actions: [...actions],
      errors: [...errors],
      rounds: [...completedRounds],
      shockCount,
      correctCount: actions.filter(item => item.correct).length,
      errorCount: errors.length
    };
  }

  function showReport() {
    stage = "report";

    const report = getReport();

    render(shell(
      "ЗВІТ ТРЕНУВАННЯ",
      "",
      `
        <div class="training-instruction">
          Завершено циклів: ${report.rounds.length}<br>
          Виконано розрядів: ${report.shockCount}<br>
          Правильних дій: ${report.correctCount}<br>
          Помилок: ${report.errorCount}
        </div>

        ${button("close-training", "ЗАВЕРШИТИ")}
      `
    ));

    onTrainingComplete(report);
  }

  // --------------------------------------------------
  // ПОДІЇ ВІД ПРИСТРОЮ
  // --------------------------------------------------

  function handleDeviceAction(action, value) {
    if (!active) return false;

    switch (action) {
      case "energy-confirmed":
        return confirmEnergy(value?.energy ?? value);

      case "charge-completed":
        chargeCompleted();
        return true;

      case "shock-completed":
        shockCompleted();
        return true;

      default:
        return false;
    }
  }

  // --------------------------------------------------
  // ОБРОБКА КНОПОК
  // --------------------------------------------------

  function handleClick(event) {
    const control = event.target.closest("[data-training-action]");

    if (!control || !container.contains(control)) return;

    const action = control.dataset.trainingAction;

    switch (action) {
        case "fifth-shock-amiodarone-150":
  handleFifthShockAnswer("amiodarone-150");
  break;

case "fifth-shock-amiodarone-300":
  handleFifthShockAnswer("amiodarone-300");
  break;

case "fifth-shock-adrenaline-2":
  handleFifthShockAnswer("adrenaline-2");
  break;

case "fifth-shock-cpr-only":
  handleFifthShockAnswer("cpr-only");
  break;

        case "maximum-amiodarone-300":
  handleMaximumAmiodaroneAnswer("300");
  break;

case "maximum-amiodarone-450":
  handleMaximumAmiodaroneAnswer("450");
  break;

case "maximum-amiodarone-600":
  handleMaximumAmiodaroneAnswer("600");
  break;

case "maximum-amiodarone-900":
  handleMaximumAmiodaroneAnswer("900");
  break;
        
      case "request-rhythm-assessment":
        requestRhythmAssessment();
        break;

      case "rhythm-answer-vf":
        handleRhythmAnswer("vf");
        break;

      case "rhythm-answer-vt":
        handleRhythmAnswer("vt");
        break;

      case "rhythm-answer-sinus":
        handleRhythmAnswer("sinus");
        break;

      case "rhythm-answer-asystole":
        handleRhythmAnswer("asystole");
        break;
        case "sinus-action-iv":
  handleSinusImmediateAction("iv");
  break;

case "sinus-action-adrenaline":
  handleSinusImmediateAction("adrenaline");
  break;

case "sinus-action-pulse":
  handleSinusImmediateAction("pulse");
  break;

        case "sinus-action-defibrillation":
  handleSinusImmediateAction("defibrillation");
  break;

case "pea-continue":
  renderPeaNextAction();
  break;

     case "asystole-continue":
  renderAsystoleNextAction();
  break;   
case "asystole-answer-pulse":
  handleAsystoleNextAction("pulse");
  break;
       case "asystole-answer-iv-adrenaline":
  handleAsystoleNextAction("iv-adrenaline");
  break;

case "asystole-answer-defibrillation":
  handleAsystoleNextAction("defibrillation");
  break;

case "asystole-answer-cardioversion":
  handleAsystoleNextAction("cardioversion");
  break;

case "asystole-answer-amiodarone":
  handleAsystoleNextAction("amiodarone");
  break; 
case "pea-answer-iv-adrenaline":
  handlePeaNextAction("iv-adrenaline");
  break;

case "pea-answer-defibrillation":
  handlePeaNextAction("defibrillation");
  break;

case "pea-answer-cardioversion":
  handlePeaNextAction("cardioversion");
  break;

case "pea-answer-amiodarone":
  handlePeaNextAction("amiodarone");
  break;
        case "adrenaline-interval-1":
  handleAdrenalineIntervalAnswer("1");
  break;

case "adrenaline-interval-3":
  handleAdrenalineIntervalAnswer("3");
  break;

case "adrenaline-interval-6":
  handleAdrenalineIntervalAnswer("6");
  break;

case "adrenaline-interval-10":
  handleAdrenalineIntervalAnswer("10");
  break;
case "vt-action-defibrillation":
  handleVtImmediateAction("defibrillation");
  break;

case "vt-action-check-pulse":
  handleVtImmediateAction("check-pulse");
  break;

case "vt-action-amiodarone":
  handleVtImmediateAction("amiodarone");
  break;

case "vt-action-adrenaline":
  handleVtImmediateAction("adrenaline");
  break;

case "vt-pulseless-shock":
  handleVtPulselessAction("shock");
  break;

case "vt-pulseless-amiodarone":
  handleVtPulselessAction("amiodarone");
  break;

case "vt-pulseless-adrenaline":
  handleVtPulselessAction("adrenaline");
  break;
        case "defib-answer-shock":
  handleDefibRhythmAnswer("shock");
  break;

case "defib-answer-pulse":
  handleDefibRhythmAnswer("pulse");
  break;

case "defib-answer-adrenaline":
  handleDefibRhythmAnswer("adrenaline");
  break;

case "defib-answer-amiodarone":
  handleDefibRhythmAnswer("amiodarone");
  break;

      case "establish-iv":
        establishIV();
        break;

      case "give-adrenaline":
        giveAdrenaline();
        break;

        case "give-amiodarone":
  giveAmiodarone();
  break;

      case "complete-care":
        completeCare();
        break;

      case "apply-gel":
        applyGel();
        break;

      case "move-oxygen":
        moveOxygen();
        break;

      case "confirm-safety":
        confirmSafety();
        break;

      case "continue-energy":
        continueEnergy();
        break;

      case "open-energy-selection":
        if (stage === "energy") {
          onDeviceAction("enable-energy-selection", {
            targetEnergy,
            round
          });
        }
        break;

      case "confirm-current-energy":
        confirmEnergy(getSelectedEnergy());
        break;

      case "start-charge":
        startCharge();
        break;

      case "final-safety-check":
        performShock();
        break;

     case "reassess-rhythm":
  reassess();
  break;

case "pea-reassess":
  if (stage === "pea-cpr-cycle") {
    reassess();
  }
  break;
case "asystole-reassess":
  if (stage === "asystole-cpr-cycle") {
    reassess();
  }
  break;
case "show-report":
  showReport();
  break;

      case "close-training":
        stop();
        break;
    }
  }

  // --------------------------------------------------
  // КОНТРОЛЬ СТАНУ ПРИСТРОЮ
  // --------------------------------------------------

  function start(options = {}) {
    if (active) return;

    active = true;
    stage = "waiting-device-power";

    scenario = options.scenario ?? getScenario();

    currentRhythm = null;
    rhythmDeck = shuffle(RHYTHMS);
    rhythmDeckPosition = 0;

    round = 0;
    targetEnergy = 150;

    actions = [];
    errors = [];
    completedRounds = [];
    roundActions = [];

    shockCount = 0;

    currentEnergyConfirmed = false;
    currentChargeCompleted = false;

    gelApplied = false;
    oxygenMovedAway = false;
    finalSafetyConfirmed = false;

    ivEstablished = false;
    lastAdrenalineAt = null;

    ensureStyles();

    container.addEventListener("click", handleClick);

    // Одразу показуємо кнопку. Жодних проміжних екранів.
    renderPowerPrompt();
  }

  function stop() {
    active = false;
    stage = "idle";

    container.removeEventListener("click", handleClick);

    if (ecgRhythms?.stop) {
      ecgRhythms.stop();
    }

    container.innerHTML = "";
  }

  function getStage() {
    return stage;
  }

  function isActive() {
    return active;
  }

  function getRhythmCategory() {
    return currentRhythm?.category ?? null;
  }

  function getTargetEnergy() {
    return targetEnergy;
  }

  function canSelectEnergy() {
    return active && stage === "energy";
  }

  function canCharge() {
    return active &&
      currentEnergyConfirmed &&
      stage === "charging";
  }

  function canShock() {
    return active &&
      currentEnergyConfirmed &&
      currentChargeCompleted &&
      gelApplied &&
      oxygenMovedAway &&
      finalSafetyConfirmed &&
      stage === "ready-to-shock";
  }

  return {
    start,
    stop,

    handleDeviceAction,
    handleDeviceState,

    isActive,
    getStage,
    getRhythmCategory,
    getTargetEnergy,

    canSelectEnergy,
    canCharge,
    canShock,

    getReport,

    getOxygenState: () => ({
      connected: false,
      movedAway: oxygenMovedAway
    }),

    getSafetyState: () => ({
      gelApplied,
      safetyChecked: finalSafetyConfirmed
    })
  };
}
