// js/training.js
// MEDIANA D500 — інтерактивний клінічний тренінг
//
// Модуль керує навчальним сценарієм і не дублює логіку дефібрилятора.
// Усі операції з пристроєм виконуються через callback onDeviceAction,
// який потрібно під'єднати до наявних модулів у index.html.

const RHYTHMS = [
  { id: "vf_coarse", category: "vf", label: "Фібриляція шлуночків" },
  { id: "vt_monomorphic", category: "vt", label: "Шлуночкова тахікардія" },
  { id: "sinus", category: "sinus", label: "Синусовий ритм" },
  { id: "asystole", category: "asystole", label: "Асистолія" }
];

const RHYTHM_ANSWER_LABELS = {
  vf: "Фібриляція шлуночків",
  vt: "Шлуночкова тахікардія",
  sinus: "Синусовий ритм",
  asystole: "Асистолія"
};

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
    "Перед розрядом переконайтеся, що кисень відведено від грудної клітки, а ніхто не торкається пацієнта, ліжка чи під’єднаного обладнання.",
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
  "rhythm-recognition": "Розпізнавання ритму ЕКГ",
  "first-assessment-wrong": "Помилка первинної оцінки",
  "pulse-absent": "Перевірка центрального пульсу: відсутній",
  "pulse-present": "Перевірка центрального пульсу: наявний",
  "wrong-energy": "Неправильний вибір енергії",
  "energy-confirmed": "Підтвердження енергії",
  "charge-completed": "Завершення заряджання",
  "shock-completed": "Виконання розряду",
  "rhythm-reassessment": "Повторна оцінка ритму",
  "team-task-completed": "Виконання командного завдання",
  "rhythm-assessment-requested": "Перехід до оцінки ритму",
  "confirm-arrest": "Підтвердження раптової зупинки кровообігу",
  oxygen_away: "Відведення кисню від грудної клітки",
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
  getScenario = () => null,
  getDeviceState = () => null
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
  let oxygenMovedAway = false;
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
  let finalSafetyConfirmed = false;

  let teamAssignments = {};
  let completedTeamTasks = new Set();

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
      entry.corrected = false;
      errors.push(entry);
    } else {
      const correctionMap = {
        "rhythm-recognition": "rhythm-recognition",
        "energy-confirmed": "wrong-energy",
        "first-assessment": "first-assessment-wrong",
        "pulse-present": "pulse-absent",
        "oxygen_away": "oxygen-away-before-connection"
      };

      const previousAction = correctionMap[action];

      if (previousAction) {
        const previousError = [...errors].reverse().find(item =>
          item.action === previousAction && !item.corrected
        );

        if (previousError) {
          previousError.corrected = true;
          entry.details = {
            ...entry.details,
            corrects: previousAction
          };
        }
      }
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

  function nextRhythm() {
    if (rhythmDeckPosition >= rhythmDeck.length) {
      // Кожен цикл містить усі чотири ритми рівно по одному разу.
      rhythmDeck = shuffle(RHYTHMS);
      rhythmDeckPosition = 0;
    }

    return { ...rhythmDeck[rhythmDeckPosition++] };
  }

  function shuffle(items) {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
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

    const options = shuffle(
      FIRST_ACTIONS.map((item, index) => ({ item, index }))
    ).map(({ item, index }) => `
      <button
        type="button"
        class="training-option"
        data-training-action="first-answer"
        data-answer="${index}">
        ${escapeHtml(item)}
      </button>
    `).join("");

    render(`
      <section class="training-panel">
        <div class="training-content training-first-assessment">
          <div class="training-question">
            Яка ваша наступна дія?
          </div>
          <div class="training-options">
            ${options}
          </div>
        </div>
      </section>
    `);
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
      "УВАГА",
      "",
      `
        <div class="training-arrest-alert">
          <div class="training-arrest-alert-icon">!</div>

          <div class="training-arrest-alert-title">
            ДИХАННЯ ВІДСУТНЄ
          </div>

          <div class="training-arrest-alert-title">
            ПУЛЬС ВІДСУТНІЙ
          </div>

          <p>Виявлено ознаки раптової зупинки кровообігу.</p>

          ${button(
            "confirm-arrest",
            "ПІДТВЕРДИТИ РАПТОВУ ЗУПИНКУ КРОВООБІГУ",
            "training-button-danger"
          )}
        </div>
      `
    ));

    stage = "assessment-result";
  }

  const TEAM_MEMBERS = [
    { id: "paramedic1", label: "Парамедик 1" },
    { id: "paramedic2", label: "Парамедик 2" },
    { id: "emt", label: "ЕМТ" }
  ];

  const TEAM_TASKS = [
    {
      id: "compressions",
      label: "Компресії грудної клітки"
    },
    {
      id: "airway",
      label: "Встановлення орофарингеального повітроводу"
    },
    {
      id: "ventilation",
      label: "Вентиляція мішком із маскою"
    },
    {
      id: "oxygen",
      label: "Під'єднання кисню"
    },
    {
      id: "monitor",
      label: "Підготовка монітора/дефібрилятора"
    }
  ];

  function renderAirway() {
    stage = "team-actions";

    const tasks = TEAM_TASKS.map(task => {
      const assigned = teamAssignments[task.id] || "";
      const completed = completedTeamTasks.has(task.id);

      const members = TEAM_MEMBERS.map(member => `
        <option
          value="${member.id}"
          ${assigned === member.id ? "selected" : ""}>
          ${member.label}
        </option>
      `).join("");

      return `
        <div class="training-team-task-card">
          <div class="training-team-task-name">
            ${escapeHtml(task.label)}
          </div>

          <select
            class="training-team-select"
            data-team-assignment="${task.id}"
            ${completed ? "disabled" : ""}>
            <option value="">Оберіть відповідального</option>
            ${members}
          </select>

          ${
            completed
              ? `<div class="training-team-status training-team-status-done">
                   Виконано · ${
                     TEAM_MEMBERS.find(member => member.id === assigned)?.label || ""
                   }
                 </div>`
              : button(
                  "complete-team-task",
                  "Відмітити виконання",
                  "training-team-complete"
                ).replace(
                  'data-training-action="complete-team-task"',
                  `data-training-action="complete-team-task" data-task-id="${task.id}"`
                )
          }
        </div>
      `;
    }).join("");

    render(shell(
      "РОЗПОДІЛ ОБОВ'ЯЗКІВ БРИГАДИ",
      "Призначте відповідального за кожну дію.",
      `
        <div class="training-team-members">
          ${TEAM_MEMBERS.map(member => `
            <div class="training-team-member">
              ${escapeHtml(member.label)}
            </div>
          `).join("")}
        </div>

        <div class="training-team-task-list">
          ${tasks}
        </div>

        <p class="training-team-hint">
          Призначення та виконання завдань фіксуються окремо. Не затримуйте оцінку ритму.
        </p>

        ${button("open-rhythm-assessment", "ОЦІНКА РИТМУ")}
      `
    ));
  }

  function completeTeamTask(taskId) {
    const task = TEAM_TASKS.find(item => item.id === taskId);

    if (!task) return;

    const assigned = teamAssignments[taskId];

    if (!assigned) {
      showHint("Спочатку призначте відповідального за цю дію.");
      return;
    }

    if (completedTeamTasks.has(taskId)) return;

    completedTeamTasks.add(taskId);

    const member = TEAM_MEMBERS.find(item => item.id === assigned);

    record("team-task-completed", true, {
      task: task.label,
      responsible: member?.label || assigned
    });

    renderAirway();
  }

  function handleTeamAssignment(event) {
    const select = event.target.closest("[data-team-assignment]");

    if (!select || !container.contains(select)) return;

    const taskId = select.dataset.teamAssignment;

    if (completedTeamTasks.has(taskId)) return;

    teamAssignments[taskId] = select.value;
  }

  function renderPowerPrompt() {
    stage = "waiting-device-power";

    render(shell(
      "ОЦІНКА РИТМУ",
      "",
      `
        <div class="training-arrest-alert">
          <div class="training-arrest-alert-title">
            УВІМКНІТЬ ДЕФІБРИЛЯТОР
          </div>

          <p>
            Увімкніть MEDIANA D500 для продовження оцінки ритму.
          </p>
        </div>
      `
    ));

    // Якщо пристрій уже ввімкнений, перевіряємо його фактичний стан.
    // Інакше очікуємо оновлення зі спільного device-state через handleDeviceState().
    handleDeviceState(getDeviceState());
  }

  function handleDeviceState(state) {
    if (!active || stage !== "waiting-device-power") {
      return false;
    }

    if (state?.power !== true) return false;

    beginRhythmAssessment();
    return true;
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
    currentRhythm = nextRhythm();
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

    const options = Object.entries(RHYTHM_ANSWER_LABELS).map(([key, label]) =>
      button(`rhythm-answer-${key}`, label)
    ).join("");

    render(shell(
      `ОЦІНКА РИТМУ — ЦИКЛ ${round}`,
      "Оцініть ЕКГ на екрані дефібрилятора та визначте ритм.",
      `
        <div class="training-instruction">
          Назва ритму не показується. Оберіть відповідь за ЕКГ.
        </div>
        <div class="training-options">${options}</div>
      `
    ));
  }

  function handleRhythmAnswer(category) {
    if (!currentRhythm || category !== currentRhythm.category) {
      record("rhythm-recognition", false, {
        selected: category,
        expected: currentRhythm?.category || null
      });

      showHint("Ритм визначено неправильно. Повторно оцініть ЕКГ. Поточний ритм не змінюється.");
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
      renderDefibPreparation();
      return;
    }

    if (currentRhythm.category === "vt" || currentRhythm.category === "sinus") {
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
        record("pulse-present", true, { shockIndicated: false });
        stage = "vt-with-pulse";

        render(shell(
          "ПУЛЬС НАЯВНИЙ",
          "Розряд у цьому сценарії не виконується.",
          `
            <p>Не виконуйте дефібриляцію як при зупинці кровообігу. Подальша тактика потребує окремого алгоритму тахікардії з пульсом.</p>
            ${button("complete-no-shock", "Завершити оцінку без розряду")}
          `
        ));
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
            <strong>Відведення кисню</strong>
            <p>${oxygenMovedAway ? "Підтверджено" : "Не підтверджено"}</p>
            ${!oxygenMovedAway ? button("confirm-oxygen-safety", "Відвести кисень від грудної клітки") : ""}
          </div>

          <div>
            <strong>Безпека персоналу</strong>
            <p>${safetyChecked ? "Перевірено" : "Не перевірено"}</p>
            ${!safetyChecked ? button("confirm-safety", "Перевірити безпеку") : ""}
          </div>
        </div>

        ${gelApplied && oxygenMovedAway && safetyChecked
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
    if (!oxygenConnected) {
      record("oxygen-away-before-connection", false);
      showHint("Спочатку під’єднайте 100% кисень на етапі кисневої підтримки.");
      return;
    }

    oxygenMovedAway = true;
    record("oxygen_away", true);
    renderDefibPreparation();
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

    if (!oxygenMovedAway) {
      showHint("Перед розрядом необхідно окремо відвести кисень від грудної клітки.");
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
        <p>Виберіть і підтвердіть потрібну енергію на самому дефібриляторі. Після підтвердження модуль автоматично перевірить значення.</p>
        ${button("open-energy-selection", "Відкрити вибір енергії на пристрої")}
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

    // Після заряджання попереднє підтвердження безпеки вже не чинне.
    // Потрібна окрема фінальна перевірка безпосередньо перед розрядом.
    safetyChecked = false;
    finalSafetyConfirmed = false;

    record("charge-completed", true, { energy: targetEnergy });

    stage = "ready-to-shock";

    render(shell(
      "ДЕФІБРИЛЯТОР ЗАРЯДЖЕНИЙ",
      `${targetEnergy} Дж.`,
      `
        <p>Перед розрядом ще раз переконайтеся, що ніхто не торкається пацієнта, ліжка чи під’єднаного обладнання, а кисень відведено від грудної клітки.</p>
        ${button("final-safety-check", "Повторно перевірити безпеку й виконати розряд")}
      `
    ));
  }

  function performShock() {
    if (!currentEnergyConfirmed || !currentChargeCompleted) {
      showHint("Спочатку виберіть енергію та дочекайтеся фактичного завершення заряджання на MEDIANA D500.");
      return;
    }

    if (!gelApplied) {
      showHint(HINTS.gel);
      return;
    }

    if (!oxygenMovedAway) {
      showHint("Перед розрядом відведіть кисень від грудної клітки.");
      return;
    }

    // Натискання цієї кнопки означає окреме фінальне підтвердження
    // користувачем: персонал відійшов, пацієнт/ліжко/обладнання вільні.
    safetyChecked = true;
    finalSafetyConfirmed = true;

    record("safety-final", true, {
      staffClear: true,
      patientClear: true,
      bedClear: true,
      equipmentClear: true
    });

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

    // Підготовчі дії мають повторюватися перед кожним наступним розрядом.
    gelApplied = false;
    oxygenMovedAway = false;
    safetyChecked = false;
    currentEnergyConfirmed = false;
    currentChargeCompleted = false;
    finalSafetyConfirmed = false;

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
        <div class="training-options">
          ${button("reassess-rhythm", "Повторна оцінка ритму")}
          ${button("show-report", "Завершити тренінг і сформувати звіт")}
        </div>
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
    finalSafetyConfirmed = false;
    safetyChecked = false;
    gelApplied = false;
    oxygenMovedAway = false;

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
        <td>${item.correct ? "Правильно" : `Помилка${item.corrected ? " — виправлено" : ""}`}</td>
        <td>${escapeHtml(Object.entries(item.details || {}).map(([key, value]) => `${key}: ${value}`).join("; "))}</td>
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
                <th>Деталі / виправлення</th>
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

      case "confirm-arrest":
        record("confirm-arrest", true);
        teamAssignments = {};
        completedTeamTasks = new Set();
        renderAirway();
        break;

      case "complete-team-task":
        completeTeamTask(control.dataset.taskId);
        break;

      case "open-rhythm-assessment":
        record("rhythm-assessment-requested", true);
        renderPowerPrompt();
        break;

      case "emt-airway":
        record("emt-airway", true);
        break;

      case "emt-ventilation":
        record("emt-ventilation", true);
        break;

      case "paramedic-compressions":
        record("paramedic-compressions", true);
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

      case "complete-no-shock":
        completeRound();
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

      case "open-energy-selection":
        if (stage === "energy") {
          onDeviceAction("enable-energy-selection", {
            targetEnergy,
            round
          });
        }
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

      case "show-report":
        showReport();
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
    oxygenMovedAway = false;
    gelApplied = false;
    safetyChecked = false;
    ivEstablished = false;
    lastAdrenalineAt = null;

    pulseAssessment = null;
    rhythmDeck = shuffle(RHYTHMS);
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
    finalSafetyConfirmed = false;

    teamAssignments = {};
    completedTeamTasks = new Set();

    container.addEventListener("click", handleClick);
    container.addEventListener("change", handleTeamAssignment);

    renderFirstQuestion();
  }

  function stop() {
    active = false;
    stage = "idle";

    container.removeEventListener("click", handleClick);
    container.removeEventListener("change", handleTeamAssignment);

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
      connected: oxygenConnected,
      movedAway: oxygenMovedAway
    }),
    getSafetyState: () => ({
      gelApplied,
      safetyChecked
    })
  };
}
