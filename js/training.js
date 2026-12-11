// js/training.js
// MEDIANA D500 — інтерактивний клінічний тренінг
//
// Модуль керує навчальним сценарієм і не дублює логіку дефібрилятора.
// Усі операції з пристроєм виконуються через callback onDeviceAction,
// який потрібно під'єднати до наявних модулів у index.html.

const RHYTHM_WEIGHTS = [
  { id: "vf_coarse", category: "vf", weight: 40 },
  { id: "vt_monomorphic", category: "vt", weight: 30 },
  { id: "sinus", category: "sinus", weight: 20 },
  { id: "asystole", category: "asystole", weight: 10 }
];

const FIRST_ACTIONS = [
  "Відновити ПДШ, оцінити дихання та пульс на центрі до 10 с",
  "Ввімкнути дефібрилятор та оцінити ритм",
  "Розпочати компресію ГК",
  "Розпочати штучну вентиляцію мішком Амбу",
  "Внутрішньовенний доступ"
];

const HINTS = {
  firstAssessment:
    "Спочатку забезпечте прохідність дихальних шляхів та оцініть дихання і центральний пульс. Оцінювання не повинно тривати понад 10 секунд.",
  airway:
    "Потрібно забезпечити прохідність дихальних шляхів відповідним надгортанним повітроводом.",
  stomach:
    "Почніть перевірку з аускультації епігастрію — проєкції шлунка.",
  lungs:
    "Потрібно вислухати обидві легені. Кожну сторону — один раз.",
  oxygen:
    "Приєднайте кисень із концентрацією 100% відповідно до обраного способу вентиляції.",
  gel:
    "Нанесіть контактний гель на контактні поверхні ручних електродів, якщо він передбачений конструкцією електродів.",
  safety:
    "Перед розрядом перевірте безпеку: ніхто не торкається пацієнта, кисень не подається над грудною кліткою.",
  energy:
    "Перевірте показання до дефібриляції та виберіть потрібну енергію.",
  pulse:
    "Оцініть центральний пульс. Не витрачайте на оцінку понад 10 секунд.",
  iv:
    "Забезпечте внутрішньовенний доступ.",
  adrenaline:
    "Перевірте показання та час попереднього введення адреналіну."
};

const ACTION_LABELS = {
  airway_lma: "Встановлення ларингеальної маски",
  airway_igel: "Встановлення i-gel",
  auscultate_stomach: "Аускультація епігастрію",
  auscultate_left: "Аускультація лівої легені",
  auscultate_right: "Аускультація правої легені",
  oxygen: "Приєднання 100% кисню",
  gel: "Нанесення гелю на електроди",
  safety: "Перевірка безпеки перед розрядом",
  iv: "Внутрішньовенний доступ",
  adrenaline: "Введення адреналіну"
};

export function createTraining({
  container,
  deviceWrap,
  ecgRhythms,
  getRuntimeSeconds = () => 0,
  getSelectedEnergy = () => null,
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
  let scenario = null;

  let currentRhythm = null;
  let round = 0;
  let targetEnergy = 150;

  let airwayType = null;
  let auscultation = {
    stomach: false,
    left: false,
    right: false
  };

  let oxygenConnected = false;
  let gelApplied = false;
  let safetyChecked = false;
  let ivEstablished = false;
  let lastAdrenalineAt = null;

  let pulseAssessment = null;
  let rhythmDeck = [];
  let rhythmDeckPosition = 0;

  let roundStartedAt = 0;
  let actions = [];
  let errors = [];
  let roundActions = [];
  let completedRounds = [];
  let defibProgress = null;

  let firstAssessmentCompleted = false;
  let airwayCompleted = false;
  let firstRhythmAssessmentCompleted = false;

  let shockCount = 0;
  let currentEnergyConfirmed = false;
  let currentChargeCompleted = false;

  const now = () => Math.max(0, Number(getRuntimeSeconds()) || 0);

  function record(action, correct = true, details = {}) {
    const entry = {
      time: now(),
      round,
      action,
      label: ACTION_LABELS[action] || action,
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

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatTime(seconds) {
    const value = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(value / 60);
    const remaining = value % 60;

    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function chooseRhythm() {
    const total = RHYTHM_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);
    let value = Math.random() * total;

    for (const item of RHYTHM_WEIGHTS) {
      value -= item.weight;

      if (value < 0) {
        return { ...item };
      }
    }

    return { ...RHYTHM_WEIGHTS[0] };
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
      rhythmDeck = shuffle([
        ...RHYTHM_WEIGHTS,
        ...RHYTHM_WEIGHTS,
        ...RHYTHM_WEIGHTS,
        ...RHYTHM_WEIGHTS
      ]);

      rhythmDeckPosition = 0;
    }

    const selected = rhythmDeck[rhythmDeckPosition++];
    return { ...selected };
  }

  function render(content) {
    container.innerHTML = `
      <section class="training-panel">
        ${content}
      </section>
    `;
  }

  function shell(title, description, content) {
    return `
      <div class="training-header">
        <div class="training-title">${escapeHtml(title)}</div>
        ${description
          ? `<div class="training-description">${escapeHtml(description)}</div>`
          : ""}
      </div>
      <div class="training-content">${content}</div>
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
    const existing = container.querySelector(".training-feedback");

    if (existing) {
      existing.innerHTML = escapeHtml(message);
      existing.className = "training-feedback training-feedback-warning";
      return;
    }

    const feedback = document.createElement("div");
    feedback.className = "training-feedback training-feedback-warning";
    feedback.textContent = message;
    container.querySelector(".training-content")?.append(feedback);
  }

  function showSuccess(message) {
    const existing = container.querySelector(".training-feedback");

    if (existing) {
      existing.textContent = message;
      existing.className = "training-feedback training-feedback-success";
      return;
    }

    const feedback = document.createElement("div");
    feedback.className = "training-feedback training-feedback-success";
    feedback.textContent = message;
    container.querySelector(".training-content")?.append(feedback);
  }

  function renderFirstQuestion() {
    stage = "first-assessment";

    const options = FIRST_ACTIONS.map((item, index) => `
      <button
        type="button"
        class="training-option"
        data-training-action="first-answer"
        data-answer="${index}">
        ${index + 1}. ${escapeHtml(item)}
      </button>
    `).join("");

    render(shell(
      "ПЕРВИННА ОЦІНКА",
      "Яка ваша наступна дія?",
      `<div class="training-options">${options}</div>`
    ));
  }

  function handleFirstAnswer(index) {
    if (index !== 0) {
      record("first-assessment-wrong", false, { selected: index });
      showHint(HINTS.firstAssessment);
      return;
    }

    firstAssessmentCompleted = true;
    record("first-assessment", true);

    render(shell(
      "РЕЗУЛЬТАТ ОЦІНКИ",
      "",
      `
        <div class="training-result-danger">ДИХАННЯ ВІДСУТНЄ</div>
        <div class="training-result-danger">ПУЛЬС ВІДСУТНІЙ</div>
        <p>Підтверджено зупинку кровообігу.</p>
        ${button("continue-airway", "Продовжити")}
      `
    ));

    stage = "assessment-result";
  }

  function renderAirway() {
    stage = "airway";

    render(shell(
      "ЗАБЕЗПЕЧЕННЯ ПРОХІДНОСТІ ДИХАЛЬНИХ ШЛЯХІВ",
      "Оберіть встановлений надгортанний повітровід.",
      `
        <div class="training-options">
          ${button("airway-lma", "Ларингеальна маска")}
          ${button("airway-igel", "i-gel")}
        </div>
      `
    ));
  }

  function selectAirway(type) {
    airwayType = type;
    airwayCompleted = true;

    record(type === "lma" ? "airway_lma" : "airway_igel", true);

    renderAuscultation();
  }

  function renderAuscultation() {
    stage = "auscultation";

    const stomachDone = auscultation.stomach;
    const leftDone = auscultation.left;
    const rightDone = auscultation.right;

    const lungsUnlocked = stomachDone;

    render(shell(
      "КОНТРОЛЬ ПОЛОЖЕННЯ ПОВІТРОВОДУ",
      "Спочатку обов'язково вислухайте епігастрій. Після цього — обидві легені в будь-якій послідовності.",
      `
        <div class="training-auscultation-list">
          <div class="training-auscultation-item">
            <span>1. Шлунок (епігастрій)</span>
            <strong>${stomachDone ? "Прослухано" : "Не прослухано"}</strong>
            ${!stomachDone ? button("auscultate-stomach", "Прослухати шлунок") : ""}
          </div>

          <div class="training-auscultation-item">
            <span>Ліва легеня</span>
            <strong>${leftDone ? "Прослухано" : "Не прослухано"}</strong>
            ${lungsUnlocked && !leftDone
              ? button("auscultate-left", "Прослухати ліву легеню")
              : ""}
          </div>

          <div class="training-auscultation-item">
            <span>Права легеня</span>
            <strong>${rightDone ? "Прослухано" : "Не прослухано"}</strong>
            ${lungsUnlocked && !rightDone
              ? button("auscultate-right", "Прослухати праву легеню")
              : ""}
          </div>
        </div>

        ${stomachDone && leftDone && rightDone
          ? button("auscultation-complete", "Завершити перевірку")
          : ""}
      `
    ));
  }

  function handleAuscultation(point) {
    if (point !== "stomach" && !auscultation.stomach) {
      record(`auscultate_${point}_wrong_order`, false);
      showHint(HINTS.stomach);
      return;
    }

    if (auscultation[point]) {
      showHint("Цю ділянку вже прослухано. Повторне прослуховування не зараховується.");
      return;
    }

    auscultation[point] = true;

    const action = {
      stomach: "auscultate_stomach",
      left: "auscultate_left",
      right: "auscultate_right"
    }[point];

    record(action, true);
    renderAuscultation();
  }

  function completeAuscultation() {
    if (!auscultation.stomach || !auscultation.left || !auscultation.right) {
      showHint(HINTS.lungs);
      return;
    }

    showSuccess("Перевірку всіх трьох ділянок виконано.");
    renderOxygen();
  }

  function renderOxygen() {
    stage = "oxygen";

    render(shell(
      "КИСНЕВА ПІДТРИМКА",
      "Під'єднайте кисень із концентрацією 100%.",
      `
        <div class="training-instruction">
          Забезпечте подачу кисню відповідно до обраного способу вентиляції.
        </div>
        ${oxygenConnected
          ? `<p class="training-feedback training-feedback-success">Кисень під'єднано.</p>
             ${button("continue-cpr", "Продовжити")}`
          : button("connect-oxygen", "Приєднати 100% кисень")}
      `
    ));
  }

  function connectOxygen() {
    if (oxygenConnected) return;

    oxygenConnected = true;
    record("oxygen", true);
    renderOxygen();
  }

  function renderInitialCPR() {
    stage = "initial-cpr";

    render(shell(
      "СЛР",
      "Продовжуйте реанімаційні заходи.",
      `
        <div class="training-instruction">
          Розпочніть компресії грудної клітки та вентиляцію відповідно до клінічного алгоритму.
        </div>
        ${button("start-rhythm-assessment", "Перейти до оцінки ритму")}
      `
    ));
  }

  function beginRhythmAssessment() {
    stage = "rhythm-assessment";
    currentRhythm = chooseRhythm();
    targetEnergy = 150;
    round = 1;
    roundStartedAt = now();
    roundActions = [];

    onRhythmChange(currentRhythm.id);

    firstRhythmAssessmentCompleted = true;

    renderRhythm();
  }

  function renderRhythm() {
    stage = "rhythm";

    render(shell(
      `ОЦІНКА РИТМУ — ЦИКЛ ${round}`,
      "Оцініть ЕКГ та оберіть наступну дію.",
      `
        <div class="training-instruction">
          Ритм відображається на екрані дефібрилятора. Назва ритму не показується.
        </div>
        ${button("confirm-rhythm-assessment", "Підтвердити оцінку ритму")}
      `
    ));
  }

  function confirmRhythmAssessment() {
    if (!currentRhythm) {
      currentRhythm = chooseRhythm();
    }

    if (round === 1) {
      if (currentRhythm.category === "vf") {
        renderDefibPreparation();
        return;
      }

      if (currentRhythm.category === "vt") {
        renderPulseAssessment();
        return;
      }

      if (currentRhythm.category === "sinus") {
        renderPulseAssessment();
        return;
      }

      if (currentRhythm.category === "asystole") {
        renderCareActions();
        return;
      }
    }

    if (currentRhythm.category === "vf") {
      renderDefibPreparation();
      return;
    }

    if (currentRhythm.category === "vt") {
      renderPulseAssessment();
      return;
    }

    if (currentRhythm.category === "sinus") {
      renderPulseAssessment();
      return;
    }

    renderCareActions();
  }

  function renderPulseAssessment() {
    stage = "pulse";

    render(shell(
      "ОЦІНКА ЦЕНТРАЛЬНОГО ПУЛЬСУ",
      "Оберіть результат оцінки.",
      `
        <div class="training-options">
          ${button("pulse-absent", "Пульс відсутній")}
          ${button("pulse-present", "Пульс наявний")}
        </div>
      `
    ));
  }

  function handlePulse(status) {
    pulseAssessment = status;

    if (currentRhythm.category === "vt") {
      if (status === "absent") {
        record("pulse-absent", true);
        renderDefibPreparation();
      } else {
        record("pulse-present", false);
        showHint("За наявності пульсу цей сценарій не передбачає виконання дефібриляції як при зупинці кровообігу. Повторно оцініть клінічну ситуацію.");
      }

      return;
    }

    if (currentRhythm.category === "sinus") {
      if (status === "present") {
        record("pulse-present", true);
        renderCareActions();
      } else {
        record("pulse-absent", false);
        showHint("Організований ритм потребує перевірки центрального пульсу. Повторно оцініть пульс.");
      }
    }
  }

  function requiresAdrenalineNow() {
    if (currentRhythm.category === "sinus") {
      return round === 1;
    }

    if (currentRhythm.category !== "asystole") {
      return false;
    }

    if (lastAdrenalineAt === null) {
      return true;
    }

    return now() - lastAdrenalineAt >= 240;
  }

  function renderCareActions() {
    stage = "care";

    const needsAdrenaline = requiresAdrenalineNow();

    render(shell(
      "НЕОБХІДНІ ДІЇ",
      "Виконайте всі дії, передбачені поточним сценарієм.",
      `
        <div class="training-care-list">
          <div>
            <strong>Внутрішньовенний доступ</strong>
            <p>${ivEstablished ? "Виконано" : "Не виконано"}</p>
            ${!ivEstablished ? button("establish-iv", "Забезпечити в/в доступ") : ""}
          </div>

          ${needsAdrenaline ? `
            <div>
              <strong>Адреналін 1 мг</strong>
              <p>${roundActions.some(item => item.action === "adrenaline") ? "Виконано" : "Потрібно виконати"}</p>
              ${ivEstablished && !roundActions.some(item => item.action === "adrenaline")
                ? button("give-adrenaline", "Ввести адреналін 1 мг")
                : ""}
            </div>
          ` : ""}
        </div>

        ${ivEstablished && !needsAdrenaline
          ? button("complete-care", "Завершити етап")
          : ""}

        ${ivEstablished && needsAdrenaline &&
          roundActions.some(item => item.action === "adrenaline")
          ? button("complete-care", "Завершити етап")
          : ""}
      `
    ));
  }

  function establishIV() {
    if (ivEstablished) return;

    ivEstablished = true;
    record("iv", true);
    renderCareActions();
  }

  function giveAdrenaline() {
    if (!ivEstablished) {
      showHint("Спочатку забезпечте внутрішньовенний доступ.");
      return;
    }

    if (!requiresAdrenalineNow()) {
      showHint("На цьому етапі введення адреналіну не передбачене погодженим сценарієм.");
      return;
    }

    lastAdrenalineAt = now();
    record("adrenaline", true, { dose: "1 мг" });
    renderCareActions();
  }

  function completeCare() {
    if (!ivEstablished) {
      showHint(HINTS.iv);
      return;
    }

    if (requiresAdrenalineNow() &&
        !roundActions.some(item => item.action === "adrenaline")) {
      showHint(HINTS.adrenaline);
      return;
    }

    completeRound();
  }

  function renderDefibPreparation() {
    stage = "defib-preparation";

    render(shell(
      "ПІДГОТОВКА ДО ДЕФІБРИЛЯЦІЇ",
      "Підготуйте ручні електроди та забезпечте безпеку перед розрядом.",
      `
        <div class="training-preparation-list">
          <div>
            <strong>Контактний гель</strong>
            <p>${gelApplied ? "Нанесено" : "Не нанесено"}</p>
            ${!gelApplied ? button("apply-gel", "Нанести гель на електроди") : ""}
          </div>

          <div>
            <strong>Безпека кисню</strong>
            <p>Перед розрядом не допускайте потоку кисню над грудною кліткою.</p>
            ${button("confirm-oxygen-safety", "Кисень відведено від грудної клітки")}
          </div>

          <div>
            <strong>Безпека персоналу</strong>
            <p>${safetyChecked ? "Перевірено" : "Не перевірено"}</p>
            ${!safetyChecked ? button("confirm-safety", "Перевірити безпеку") : ""}
          </div>
        </div>

        ${gelApplied && safetyChecked
          ? button("continue-energy", "Перейти до вибору енергії")
          : ""}
      `
    ));
  }

  function applyGel() {
    if (gelApplied) return;

    gelApplied = true;
    record("gel", true);
    renderDefibPreparation();
  }

  function confirmOxygenSafety() {
    record("oxygen-safety", true);
    oxygenConnected = true;
    showSuccess("Підтверджено: потік кисню не спрямований на грудну клітку.");
  }

  function confirmSafety() {
    safetyChecked = true;
    record("safety", true);
    renderDefibPreparation();
  }

  function continueEnergy() {
    if (!gelApplied) {
      showHint(HINTS.gel);
      return;
    }

    if (!safetyChecked) {
      showHint(HINTS.safety);
      return;
    }

    stage = "energy";
    currentEnergyConfirmed = false;
    currentChargeCompleted = false;

    render(shell(
      "ВИБІР ЕНЕРГІЇ",
      `Потрібна енергія: ${targetEnergy} Дж.`,
      `
        <div class="training-energy-target">
          Цільове значення: <strong>${targetEnergy} Дж</strong>
        </div>
        <p>Виберіть та підтвердіть енергію на самому дефібриляторі.</p>
        ${button("confirm-energy", "Підтвердити вибір енергії на пристрої")}
      `
    ));

    onDeviceAction("enable-energy-selection", {
      targetEnergy,
      round
    });
  }

  function confirmEnergy(value) {
    const selected = Number(value ?? getSelectedEnergy());

    if (selected !== targetEnergy) {
      record("wrong-energy", false, {
        selectedEnergy: selected,
        targetEnergy
      });

      showHint(`Для цього розряду потрібно вибрати ${targetEnergy} Дж.`);
      return false;
    }

    currentEnergyConfirmed = true;
    record("energy-confirmed", true, { energy: selected });

    onDeviceAction("energy-confirmed", {
      energy: selected,
      round
    });

    stage = "charging";

    render(shell(
      "ЗАРЯДЖАННЯ",
      `Підтверджено ${targetEnergy} Дж.`,
      `
        <p>Виконайте заряджання за допомогою органів керування MEDIANA D500.</p>
        ${button("start-charge", "Зарядити дефібрилятор")}
      `
    ));

    return true;
  }

  function startCharge() {
    if (!currentEnergyConfirmed) {
      showHint(HINTS.energy);
      return;
    }

    onDeviceAction("start-charge", {
      energy: targetEnergy,
      round
    });

    showSuccess("Команду заряджання передано пристрою.");
  }

  function chargeCompleted() {
    currentChargeCompleted = true;
    record("charge-completed", true, { energy: targetEnergy });

    stage = "ready-to-shock";

    render(shell(
      "ДЕФІБРИЛЯТОР ЗАРЯДЖЕНИЙ",
      `${targetEnergy} Дж.`,
      `
        <p>Перед розрядом ще раз переконайтеся, що ніхто не торкається пацієнта.</p>
        ${button("final-safety-check", "Підтвердити безпеку та виконати розряд")}
      `
    ));
  }

  function performShock() {
    if (!currentEnergyConfirmed || !currentChargeCompleted) {
      showHint("Спочатку виберіть енергію та завершіть заряджання.");
      return;
    }

    if (!safetyChecked) {
      showHint(HINTS.safety);
      return;
    }

    onDeviceAction("perform-shock", {
      energy: targetEnergy,
      round
    });
  }

  function shockCompleted() {
    shockCount++;

    record("shock-completed", true, {
      energy: targetEnergy,
      shockNumber: shockCount
    });

    if (!gelApplied) {
      showHint("ЗАПАХЛО СМАЛЕНИМ — перед розрядом не було нанесено контактний гель.");
    }

    completeRound();
  }

  function completeRound() {
    stage = "round-complete";

    const elapsed = Math.max(0, now() - roundStartedAt);

    completedRounds.push({
      round,
      rhythm: currentRhythm?.category || null,
      rhythmId: currentRhythm?.id || null,
      startedAt: roundStartedAt,
      completedAt: now(),
      elapsed,
      actions: [...roundActions]
    });

    render(shell(
      `ЦИКЛ ${round} ЗАВЕРШЕНО`,
      "Продовжуйте СЛР до наступної оцінки ритму.",
      `
        <div class="training-cycle-time">
          Час від початку циклу: <strong>${formatTime(elapsed)}</strong>
        </div>
        ${button("reassess-rhythm", "Повторна оцінка ритму")}
      `
    ));
  }

  function reassess() {
    const elapsed = Math.max(0, now() - roundStartedAt);

    let timing = "on-time";

    if (elapsed < 120) timing = "early";
    if (elapsed > 120) timing = "late";

    record("rhythm-reassessment", true, {
      elapsed,
      target: 120,
      timing
    });

    round++;

    targetEnergy = 200;
    currentRhythm = nextRhythm();

    pulseAssessment = null;
    roundStartedAt = now();
    roundActions = [];

    currentEnergyConfirmed = false;
    currentChargeCompleted = false;
    safetyChecked = false;

    onRhythmChange(currentRhythm.id);

    renderRhythm();
  }

  function showReport() {
    active = false;
    stage = "report";

    const correctCount = actions.filter(item => item.correct).length;
    const errorCount = errors.length;

    const rows = actions.map(item => `
      <tr>
        <td>${formatTime(item.time)}</td>
        <td>${escapeHtml(item.label)}</td>
        <td>${item.correct ? "Правильно" : "Помилка"}</td>
      </tr>
    `).join("");

    const roundRows = completedRounds.map(item => `
      <tr>
        <td>${item.round}</td>
        <td>${formatTime(item.startedAt)}</td>
        <td>${formatTime(item.completedAt)}</td>
        <td>${formatTime(item.elapsed)}</td>
      </tr>
    `).join("");

    render(shell(
      "ЗВІТ ЗА РЕЗУЛЬТАТАМИ ТРЕНІНГУ",
      "Підсумок дій та часових показників.",
      `
        <div class="training-report-summary">
          <div>
            <strong>${correctCount}</strong>
            <span>Зафіксованих правильних дій</span>
          </div>
          <div>
            <strong>${errorCount}</strong>
            <span>Помилок</span>
          </div>
          <div>
            <strong>${shockCount}</strong>
            <span>Виконаних розрядів</span>
          </div>
        </div>

        <h3>Часові показники циклів</h3>
        <div class="training-table-wrap">
          <table class="training-table">
            <thead>
              <tr>
                <th>Цикл</th>
                <th>Початок</th>
                <th>Завершення</th>
                <th>Тривалість</th>
              </tr>
            </thead>
            <tbody>${roundRows || "<tr><td colspan='4'>Цикли не завершені</td></tr>"}</tbody>
          </table>
        </div>

        <h3>Хронологія дій</h3>
        <div class="training-table-wrap">
          <table class="training-table">
            <thead>
              <tr>
                <th>Час</th>
                <th>Дія</th>
                <th>Результат</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        ${button("close-training", "Завершити тренінг")}
      `
    ));

    onTrainingComplete(getReport());
  }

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

  function handleClick(event) {
    const control = event.target.closest("[data-training-action]");
    if (!control || !container.contains(control)) return;

    const action = control.dataset.trainingAction;

    switch (action) {
      case "first-answer":
        handleFirstAnswer(Number(control.dataset.answer));
        break;

      case "continue-airway":
        renderAirway();
        break;

      case "airway-lma":
        selectAirway("lma");
        break;

      case "airway-igel":
        selectAirway("igel");
        break;

      case "auscultate-stomach":
        handleAuscultation("stomach");
        break;

      case "auscultate-left":
        handleAuscultation("left");
        break;

      case "auscultate-right":
        handleAuscultation("right");
        break;

      case "auscultation-complete":
        completeAuscultation();
        break;

      case "connect-oxygen":
        connectOxygen();
        break;

      case "continue-cpr":
        renderInitialCPR();
        break;

      case "start-rhythm-assessment":
        beginRhythmAssessment();
        break;

      case "confirm-rhythm-assessment":
        confirmRhythmAssessment();
        break;

      case "pulse-absent":
        handlePulse("absent");
        break;

      case "pulse-present":
        handlePulse("present");
        break;

      case "establish-iv":
        establishIV();
        break;

      case "give-adrenaline":
        giveAdrenaline();
        break;

      case "complete-care":
        completeCare();
        break;

      case "apply-gel":
        applyGel();
        break;

      case "confirm-oxygen-safety":
        confirmOxygenSafety();
        break;

      case "confirm-safety":
        confirmSafety();
        break;

      case "continue-energy":
        continueEnergy();
        break;

      case "confirm-energy":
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

      case "close-training":
        stop();
        break;
    }
  }

  function start(options = {}) {
    if (active) return;

    active = true;
    stage = "first-assessment";

    scenario = options.scenario ?? getScenario();

    round = 0;
    targetEnergy = 150;

    airwayType = null;
    auscultation = {
      stomach: false,
      left: false,
      right: false
    };

    oxygenConnected = false;
    gelApplied = false;
    safetyChecked = false;
    ivEstablished = false;
    lastAdrenalineAt = null;

    pulseAssessment = null;
    rhythmDeck = [];
    rhythmDeckPosition = 0;

    actions = [];
    errors = [];
    roundActions = [];
    completedRounds = [];

    shockCount = 0;
    currentRhythm = null;

    firstAssessmentCompleted = false;
    airwayCompleted = false;
    firstRhythmAssessmentCompleted = false;

    currentEnergyConfirmed = false;
    currentChargeCompleted = false;

    container.addEventListener("click", handleClick);

    renderFirstQuestion();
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
      stage === "ready-to-shock";
  }

  return {
    start,
    stop,
    handleDeviceAction,
    isActive,
    getStage,
    getRhythmCategory,
    getTargetEnergy,
    canSelectEnergy,
    canCharge,
    canShock,
    getReport
  };
}
