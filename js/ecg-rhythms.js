
/**
 * MEDIANA D500 — ECG RHYTHMS
 *
 * 7 навчальних форм ЕКГ:
 * - Синусовий ритм
 * - ШТ мономорфна
 * - ШТ поліморфна
 * - Torsades de pointes
 * - Асистолія
 * - ФШ дрібнохвильова
 * - ФШ великохвильова
 *
 * Повільніша анімація.
 * Збереження координат області.
 * Переміщення та зміна розміру області.
 *
 * Не керує клінічними сценаріями.
 * Не змінює device-state.js.
 */

const STORAGE_KEY = "mediana-ecg-layout-v1";

const DEFAULT_LAYOUT = {
  x: 19,
  y: 23,
  w: 44,
  h: 3.2,
  scale: 1,
  amplitude: 1
};

/* =========================================
   1. БІБЛІОТЕКА РИТМІВ
========================================= */

const RHYTHMS = {
  vt_monomorphic: {
    name: "ШТ мономорфна",
    type: "vt_monomorphic",
    rate: 180
  },

  vt_polymorphic: {
    name: "ШТ поліморфна",
    type: "vt_polymorphic",
    rate: 180
  },

  torsades: {
    name: "Веретеноподібна ШТ (torsades de pointes)",
    type: "torsades",
    rate: 170
  },

  asystole: {
    name: "Асистолія",
    type: "asystole"
  },

  vf_fine: {
    name: "ФШ дрібнохвильова",
    type: "vf_fine"
  },

  vf_coarse: {
    name: "ФШ великохвильова",
    type: "vf_coarse"
  },

  sinus: {
    name: "Звичайний синусовий ритм",
    type: "sinus",
    rate: 50
  }
};


/* =========================================
   2. ДОПОМІЖНІ ФУНКЦІЇ
========================================= */

function gaussian(x, center, width) {
  const d = (x - center) / width;
  return Math.exp(-0.5 * d * d);
}

function normalizePhase(value) {
  return ((value % 1) + 1) % 1;
}

/* =========================================
   3. СИНУСОВИЙ РИТМ

   Послідовність P — QRS — T.
   Вузький QRS, плавний зубець T.
========================================= */

function sinusWave(phase) {
  const profile = [
    0.09, 0.10, 0.12, 0.04, -0.01, -0.08, -0.12, -0.14,
    0.01, 0.39, 0.78, 0.94, 0.18, -0.17, -0.57, -0.52,
    -0.44, -0.33, -0.28, -0.21, -0.17, -0.14, -0.08, -0.03,

    // T — округлий позитивний зубець
    0.00, 0.035, 0.075, 0.115, 0.135, 0.140,
    0.125, 0.095, 0.060, 0.030, 0.005,

    // Ізолінія після T
    -0.01, -0.03, -0.03, 0.00, -0.01, 0.00,
    0.01, 0.02, 0.01, 0.01, 0.00, 0.03,
    0.02, 0.01, 0.02, 0.02, 0.01, 0.00,
    0.01, 0.00, -0.01, -0.03, -0.02, -0.01,
    -0.01, 0.00, -0.01, -0.02, -0.03, -0.03
  ];

  const p = normalizePhase(phase);
  const position = p * profile.length;

  const index = Math.floor(position) % profile.length;
  const nextIndex = (index + 1) % profile.length;
  const fraction = position - Math.floor(position);

  const current = profile[index];
  const next = profile[nextIndex];

  let value;

  // Плавна інтерполяція тільки в зоні T
  if (index >= 22 && index <= 34) {
    const p0 = profile[Math.max(0, index - 1)];
    const p1 = current;
    const p2 = next;
    const p3 = profile[(index + 2) % profile.length];

    const t = fraction;
    const t2 = t * t;
    const t3 = t2 * t;

    value = 0.5 * (
      2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  } else {
    value = current + (next - current) * fraction;
  }

  return value;
}
/* =========================================
   4. МОНОМОРФНА ШТ

   Регулярні широкі комплекси.
   Однакова форма кожного циклу.
   Без виражених зубців P.
========================================= */
function monomorphicVT(phase, beatNumber = 0) {
  const p = normalizePhase(-phase);

  const bottom = -0.58;

  // Профілі трьох послідовних комплексів,
  // зняті з форми затвердженого еталона.
  const profiles = [
    [
      0, 0.17, 0.42, 0.65, 0.82,
      0.91, 0.95, 0.97, 0.97, 0.95,
      0.91, 0.85, 0.78, 0.70, 0.61,
      0.52, 0.42, 0.31, 0.20, 0.05, 0
    ],
    [
      0, 0.14, 0.38, 0.59, 0.74,
      0.84, 0.90, 0.96, 0.98, 0.98,
      0.95, 0.91, 0.85, 0.77, 0.67,
      0.58, 0.48, 0.38, 0.29, 0.18, 0
    ],
    [
      0, 0.13, 0.34, 0.53, 0.68,
      0.82, 0.91, 0.96, 0.98, 0.98,
      0.94, 0.89, 0.81, 0.72, 0.62,
      0.52, 0.41, 0.31, 0.21, 0.09, 0
    ]
  ];

  // Чергування: нижчий, нижчий, високий.
  const index = ((-beatNumber % 3) + 3) % 3;

  const profile = profiles[index];

  const peak = index === 2 ? 0.78 : 0.63;

  // Інтерполяція між контрольними точками.
  const position = p * (profile.length - 1);
  const left = Math.floor(position);
  const right = Math.min(left + 1, profile.length - 1);
  const fraction = position - left;

  const value =
    profile[left] * (1 - fraction) +
    profile[right] * fraction;

  return bottom + (peak - bottom) * value;
}
/* =========================================
   5. ПОЛІМОРФНА ШТ

   Швидкий ритм.
   Морфологія, амплітуда та ширина
   комплексів змінюються від циклу до циклу.
========================================= */

function polymorphicVT(phase, beatNumber) {
  // Безперервний профіль, оцифрований
  // з оригінального фото MEDIANA D500.
  const profile = [
    0.520, 0.289, 0.103, -0.018, -0.204, -0.264, -0.074, 0.115, 0.397, 0.596, 0.730, 0.698,
    0.497, 0.223, -0.097, -0.350, -0.655, -0.886, -0.861, -0.428, 0.048, 0.325, 0.487, 0.585,
    0.594, 0.561, 0.464, 0.338, 0.162, -0.098, -0.420, -0.625, -0.427, -0.118, 0.178, 0.328,
    0.440, 0.488, 0.491, 0.419, 0.276, 0.047, -0.106, -0.274, -0.365, -0.289, -0.051, 0.183,
    0.430, 0.550, 0.364, 0.145, 0.045, 0.257, 0.550, 0.778, 0.875, 0.872, 0.727, 0.532,
    0.278, 0.000, -0.207, -0.470, -0.698, -0.506, -0.146, 0.074, 0.233, 0.268, 0.248, 0.205,
    0.131, 0.037, -0.050, -0.194, -0.361, -0.617, -0.691, -0.368, -0.014, 0.288, 0.413, 0.497,
    0.543, 0.499, 0.393, 0.207, -0.046, -0.198, -0.355, -0.485, -0.428, -0.182, 0.084, 0.343,
    0.630, 0.808, 0.895, 0.786, 0.625, 0.393, 0.175, -0.006, -0.281, -0.336, -0.123, 0.067,
    0.168, 0.156, 0.086, 0.036, -0.041, -0.063, -0.037, -0.022, -0.088, -0.191, -0.379, -0.167,
    0.187, 0.439, 0.507, 0.501, 0.472, 0.382, 0.245, 0.077, -0.172, -0.385, -0.544, -0.771,
    -0.842, -0.632, -0.379, -0.066, 0.231, 0.428, 0.552, 0.531, 0.385, 0.202, -0.020, -0.254,
    -0.501, -0.526, -0.184, 0.284, 0.611, 0.717, 0.716, 0.664, 0.559, 0.401, 0.194, 0.015,
    -0.228, -0.505, -0.776, -0.716, -0.383, -0.059, 0.164, 0.302, 0.409, 0.469, 0.438, 0.276,
    0.061, -0.141, -0.261, -0.412, -0.475, -0.275, 0.010, 0.232, 0.507, 0.686, 0.696, 0.534
  ];

  // Уся ширина шаблону відповідає 13.5 циклам.
  const totalCycles = 13.5;
  const absoluteCycle = beatNumber + phase;

  const position =
    normalizePhase(absoluteCycle / totalCycles) *
    profile.length;

  const index = Math.floor(position);
  const fraction = position - index;

  const p0 = profile[(index - 1 + profile.length) % profile.length];
  const p1 = profile[index % profile.length];
  const p2 = profile[(index + 1) % profile.length];
  const p3 = profile[(index + 2) % profile.length];

  const t = fraction;
  const t2 = t * t;
  const t3 = t2 * t;

  // Плавна інтерполяція оцифрованого контуру.
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}
/* =========================================
   6. TORSADES DE POINTES

   Циклічна зміна амплітуди та полярності.
   Характерне поступове наростання,
   зменшення та зміна напрямку комплексів.
========================================= */

function torsadesWave(position) {
  const profile = [
    -0.535, -0.359, -0.152, 0.288, 0.679, 0.364, -0.253, -0.399,
    -0.096, 0.136, -0.263, -0.126, -0.015, 0.061, 0.061, 0.051,
    -0.288, -0.237, 0.157, 0.227, 0.149, 0.088, -0.111, -0.596,
    -0.515, 0.222, 0.298, 0.217, 0.096, 0.015, -0.096, -0.611,
    -0.606, -0.141, -0.005, 0.045, 0.071, 0.258, 0.500, 0.005,
    -0.515, -0.298, -0.106, 0.015, 0.197, 0.553, 0.485, -0.217,
    -0.818, -0.480, -0.212, 0.071, 0.626, 0.788, 0.111, -0.753,
    -0.606, -0.237, 0.111, 0.768, 0.808, -0.051, -0.652, -0.505,
    -0.283, -0.071, 0.273, 0.551, 0.157, -0.348, -0.298, 0.106,
    -0.040, -0.192, -0.106, 0.015, 0.071, 0.045, -0.071, -0.409,
    -0.167, 0.136, 0.111, 0.020, -0.116, -0.439, -0.538, 0.167,
    0.288, 0.207, 0.025, -0.081, -0.394, -0.614, -0.066, 0.177,
    0.146, 0.005, -0.273, -0.177, -0.056, 0.035, 0.283, 0.520,
    0.157, -0.636, -0.616, -0.354, -0.076, 0.369, 0.758, 0.422,
    -0.581, -0.879, -0.535, -0.217, 0.202, 0.760, 0.621, -0.015,
    -0.692, -0.566, -0.242, 0.162, 0.697, 0.667, 0.071, -0.389
  ];

  const p = normalizePhase(position);
  const index = p * (profile.length - 1);

  const left = Math.floor(index);
  const right = Math.min(left + 1, profile.length - 1);
  const fraction = index - left;

  return (
    profile[left] * (1 - fraction) +
    profile[right] * fraction
  );
}
/* =========================================
   7. ХАОТИЧНІ КОЛИВАННЯ ФШ

   Неперіодичне на вигляд поєднання
   хвиль різної частоти та фази.
========================================= */

function irregularVF(time) {
  const modulation1 =
    Math.sin(time * 1.7);

  const modulation2 =
    Math.sin(time * 0.83 + 1.2);

  return (
    0.42 * Math.sin(time * 13.7 + modulation1 * 1.4) +
    0.30 * Math.sin(time * 19.3 + modulation2 * 1.7) +
    0.22 * Math.sin(time * 27.1 + Math.sin(time * 2.3)) +
    0.13 * Math.sin(time * 34.7 + modulation1) +
    0.09 * Math.sin(time * 42.3 + modulation2 * 2)
  );
}


/* =========================================
   8. ГЕНЕРАТОР СИГНАЛУ
========================================= */

function getSignal(type, time, rate) {

  /* АСИСТОЛІЯ
     Майже рівна лінія.
     Ледь помітні нерегулярні коливання.
  */

if (type === "asystole") {
  return (
    0.12 * Math.sin(time * 0.62 + 0.2) +
    0.055 * Math.sin(time * 0.93 + 1.7) +
    0.035 * Math.sin(time * 0.38 + 2.4) +
    0.018 * Math.sin(time * 2.1 + 0.6) +
    0.008 * Math.sin(time * 3.7 + 1.3)
  );
}


  /* ФШ ВЕЛИКОХВИЛЬОВА */

  if (type === "vf_coarse") {
    return irregularVF(time) * 0.90;
  }


  /* ФШ ДРІБНОХВИЛЬОВА */

  if (type === "vf_fine") {
    return irregularVF(time) * 0.20;
  }
if (type === "torsades") {
  return torsadesWave(normalizePhase(time));
}

  const period = 60 / rate;

  // Невелика зміна циклу для поліморфної ШТ
  const cyclePosition =
    type === "vt_polymorphic"
      ? time / period + 0.035 * Math.sin(time * 1.8)
      : time / period;

  const beatNumber = Math.floor(cyclePosition);
  const phase = normalizePhase(cyclePosition);


  switch (type) {

    case "sinus":
      return sinusWave(phase);

  case "vt_monomorphic":
  return monomorphicVT(phase, beatNumber);

    case "vt_polymorphic":
      return polymorphicVT(phase, beatNumber);

    default:
      return 0;
  }
}


/* =========================================
   9. СТВОРЕННЯ МОДУЛЯ
========================================= */

export function createEcgRhythms({
  deviceWrap,
  coordinatePanel = null,
  selectedName = null,
  defaultLayout = DEFAULT_LAYOUT,
  maskColor = "#101010",
  speed = 10,
  onPositionChange = () => {}
} = {}) {

  if (!deviceWrap) {
    throw new Error("ECG: не передано deviceWrap.");
  }

  if (typeof onPositionChange !== "function") {
    throw new TypeError(
      "ECG: onPositionChange має бути функцією."
    );
  }

  let layout = loadLayout();

  let active = false;
  let editorEnabled = false;
  let currentRhythm = null;

  let animationFrame = null;
  let animationStart = null;

  let dragging = null;
  let currentSpeed = speed;


  /* ---------- МАСКА ТА CANVAS ---------- */

  const layer = document.createElement("div");

  layer.className = "ecg-layer";

  Object.assign(layer.style, {
    position: "absolute",
    display: "none",
    overflow: "hidden",
    background: maskColor,
    zIndex: "20",
    pointerEvents: "none",
    boxSizing: "border-box"
  });

  const canvas = document.createElement("canvas");

  Object.assign(canvas.style, {
    display: "block",
    width: "100%",
    height: "100%"
  });

  layer.appendChild(canvas);


  /* ---------- РАМКА РЕДАКТОРА ---------- */

  const editor = document.createElement("div");

  editor.className = "ecg-editor";

  Object.assign(editor.style, {
    position: "absolute",
    display: "none",
    border: "2px dashed #00d5ff",
    boxSizing: "border-box",
    zIndex: "30",
    cursor: "move",
    touchAction: "none"
  });

  const resizeHandle = document.createElement("div");

  Object.assign(resizeHandle.style, {
    position: "absolute",
    width: "14px",
    height: "14px",
    right: "-7px",
    bottom: "-7px",
    background: "#ffd34e",
    border: "2px solid #111820",
    borderRadius: "3px",
    cursor: "nwse-resize",
    touchAction: "none"
  });

  editor.appendChild(resizeHandle);

  deviceWrap.appendChild(layer);
  deviceWrap.appendChild(editor);

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(
      "ECG: не вдалося створити Canvas-контекст."
    );
  }


  /* =========================================
     10. ЗБЕРЕЖЕННЯ КООРДИНАТ
  ========================================= */

  function loadLayout() {
    const fallback = {
      ...DEFAULT_LAYOUT,
      ...(defaultLayout || {})
    };

    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY)
      );

      const result = {
        ...fallback,
        ...(saved || {})
      };

      for (const key of [
        "x", "y", "w", "h", "scale", "amplitude"
      ]) {
        if (!Number.isFinite(result[key])) {
          result[key] = fallback[key];
        }
      }

      if (
        result.x < 0 ||
        result.y < 0 ||
        result.w <= 0 ||
        result.h <= 0 ||
        result.x + result.w > 100 ||
        result.y + result.h > 100
      ) {
        return { ...fallback };
      }

      if (result.scale <= 0) {
        result.scale = fallback.scale;
      }

      if (result.amplitude <= 0) {
        result.amplitude = fallback.amplitude;
      }

      return result;

    } catch (error) {
      return { ...fallback };
    }
  }


  function saveLayout() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(layout)
      );
    } catch (error) {
      console.error(
        "ECG: не вдалося зберегти координати.",
        error
      );
    }
  }


  /* =========================================
     11. РОЗТАШУВАННЯ ОБЛАСТІ
  ========================================= */

  function applyLayout() {
    const styles = {
      left: layout.x + "%",
      top: layout.y + "%",
      width: layout.w + "%",
      height: layout.h + "%"
    };

    Object.assign(layer.style, styles);
    Object.assign(editor.style, styles);

    updateCoordinates();

    if (active) {
      resizeCanvas();
    }
  }


  function updateCoordinates() {
    if (!editorEnabled) return;

    const coordinates =
      `X: ${layout.x.toFixed(4)}% · ` +
      `Y: ${layout.y.toFixed(4)}% · ` +
      `W: ${layout.w.toFixed(4)}% · ` +
      `H: ${layout.h.toFixed(4)}%`;

    if (coordinatePanel) {
      coordinatePanel.textContent =
        coordinates +
        ` · Масштаб: ${layout.scale.toFixed(2)}` +
        ` · Амплітуда: ${layout.amplitude.toFixed(2)}`;
    }

    if (selectedName) {
      selectedName.textContent = "Область ЕКГ";
    }

    onPositionChange({ ...layout });
  }


  /* =========================================
     12. РОЗМІР CANVAS
  ========================================= */

  function resizeCanvas() {
    const rect = layer.getBoundingClientRect();

    if (!rect.width || !rect.height) {
      return;
    }

    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    context.setTransform(
      dpr, 0, 0, dpr, 0, 0
    );
  }


  /* =========================================
     13. МАЛЮВАННЯ ЕКГ
  ========================================= */

  function draw(elapsedSeconds) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (!width || !height || !currentRhythm) {
      return;
    }

    context.clearRect(0, 0, width, height);

    const rhythm = RHYTHMS[currentRhythm];
    const centerY = height / 2;

   const amplitude =
  height * 0.48 *
  layout.amplitude *
  layout.scale;

    context.beginPath();

    context.strokeStyle = "#39ff72";
    context.lineWidth = Math.max(1, height * 0.009);
    context.lineJoin = "round";
    context.lineCap = "round";

    const samples = Math.max(
      200,
      Math.ceil(width * 2)
    );

    for (let i = 0; i <= samples; i++) {
      const x = width * i / samples;

   // Для мономорфної ШТ показуємо 4 повних цикли
// на всій видимій ширині ЕКГ.
        const signalTime =
  currentRhythm === "vt_monomorphic"
    ? elapsedSeconds * 0.150 -
      (x / width) * 15 * (60 / rhythm.rate)

    : currentRhythm === "torsades"
      ? x / width - elapsedSeconds * 0.05

      : currentRhythm === "sinus"
        ? (x / width) * 4.5 * (60 / rhythm.rate) -
          elapsedSeconds

        : currentRhythm === "vt_polymorphic"
          ? (x / width) * 13.5 * (60 / rhythm.rate) -
            elapsedSeconds

          : (currentRhythm === "vf_fine" ||
             currentRhythm === "vf_coarse")
            ? elapsedSeconds * 0.7 - x / currentSpeed

            : elapsedSeconds - x / currentSpeed;
      const value = getSignal(
        rhythm.type,
        signalTime,
        rhythm.rate
      );

      const y = centerY - value * amplitude;

      if (i === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }

  context.stroke();
  }
  
  /* =========================================
     14. АНІМАЦІЯ
  ========================================= */

  function animate(timestamp) {
    if (!active) return;

    if (animationStart === null) {
      animationStart = timestamp;
    }

    const elapsedSeconds =
      (timestamp - animationStart) / 1000;

    draw(elapsedSeconds);

    animationFrame =
      requestAnimationFrame(animate);
  }


  /* =========================================
     15. ЗАПУСК РИТМУ
  ========================================= */

  function start(rhythmId) {
    if (!RHYTHMS[rhythmId]) {
      throw new Error(
        "ECG: невідомий ритм " + rhythmId
      );
    }

    stop();

    currentRhythm = rhythmId;
    active = true;
    animationStart = null;

    layer.style.display = "block";

    resizeCanvas();

    animationFrame =
      requestAnimationFrame(animate);
  }


  /* =========================================
     16. ЗУПИНКА РИТМУ
  ========================================= */

  function stop() {
    active = false;

    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    animationStart = null;
    currentRhythm = null;

    layer.style.display = "none";
  }


  /* =========================================
     17. РЕДАКТОР ОБЛАСТІ
  ========================================= */

  function setEditorEnabled(enabled) {
    editorEnabled = Boolean(enabled);

    if (!editorEnabled) {
      dragging = null;
    }

    editor.style.display =
      editorEnabled ? "block" : "none";

    editor.hidden = !editorEnabled;

    editor.style.visibility =
      editorEnabled ? "visible" : "hidden";

    editor.style.pointerEvents =
      editorEnabled ? "auto" : "none";

    layer.style.display =
      active ? "block" : "none";

    if (editorEnabled) {
      applyLayout();
      updateCoordinates();
    }
  }


  editor.addEventListener(
    "pointerdown",
    event => {
      if (!editorEnabled) return;

      event.preventDefault();

      const rect =
        deviceWrap.getBoundingClientRect();

      dragging = {
        resize: event.target === resizeHandle,
        startX: event.clientX,
        startY: event.clientY,
        original: { ...layout },
        rect
      };

      editor.setPointerCapture(event.pointerId);
    }
  );


  editor.addEventListener(
    "pointermove",
    event => {
      if (!editorEnabled || !dragging) return;

      const dx =
        (event.clientX - dragging.startX) /
        dragging.rect.width * 100;

      const dy =
        (event.clientY - dragging.startY) /
        dragging.rect.height * 100;

      const original = dragging.original;

      if (dragging.resize) {
        layout.w = Math.max(
          0.5,
          Math.min(
            100 - layout.x,
            original.w + dx
          )
        );

        layout.h = Math.max(
          0.5,
          Math.min(
            100 - layout.y,
            original.h + dy
          )
        );

      } else {
        layout.x = Math.max(
          0,
          Math.min(
            100 - layout.w,
            original.x + dx
          )
        );

        layout.y = Math.max(
          0,
          Math.min(
            100 - layout.h,
            original.y + dy
          )
        );
      }

      applyLayout();
    }
  );


  function finishEditing() {
    if (!dragging) return;

    dragging = null;

    saveLayout();
    resizeCanvas();
    updateCoordinates();
  }


  editor.addEventListener(
    "pointerup",
    finishEditing
  );

  editor.addEventListener(
    "pointercancel",
    finishEditing
  );


  /* =========================================
     18. НАЛАШТУВАННЯ МАСШТАБУ
  ========================================= */

  function setScale(value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        "ECG: некоректний масштаб."
      );
    }

    layout.scale = value;

    saveLayout();
    updateCoordinates();
  }


  function setAmplitude(value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        "ECG: некоректна амплітуда."
      );
    }

    layout.amplitude = value;

    saveLayout();
    updateCoordinates();
  }


  function setSpeed(value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(
        "ECG: некоректна швидкість."
      );
    }

    currentSpeed = value;
  }


  /* =========================================
     19. ВСТАНОВЛЕННЯ КООРДИНАТ
  ========================================= */

  function setLayout(newLayout) {
    const next = {
      ...layout,
      ...newLayout
    };

    for (const key of ["x", "y", "w", "h"]) {
      if (!Number.isFinite(next[key])) {
        throw new TypeError(
          "ECG: некоректна координата " + key
        );
      }
    }

    if (
      next.x < 0 ||
      next.y < 0 ||
      next.w <= 0 ||
      next.h <= 0 ||
      next.x + next.w > 100 ||
      next.y + next.h > 100
    ) {
      throw new RangeError(
        "ECG: область виходить за межі пристрою."
      );
    }

    layout = next;

    applyLayout();
    saveLayout();
  }


  /* =========================================
     20. ОТРИМАННЯ ДАНИХ
  ========================================= */

  function getLayout() {
    return { ...layout };
  }


  function getRhythms() {
    return Object.fromEntries(
      Object.entries(RHYTHMS).map(
        ([id, rhythm]) => [
          id,
          { ...rhythm }
        ]
      )
    );
  }


  function getCurrentRhythm() {
    return currentRhythm;
  }


  function isActive() {
    return active;
  }


  /* =========================================
     21. ІНІЦІАЛІЗАЦІЯ
  ========================================= */

  applyLayout();

  const resizeObserver =
    new ResizeObserver(() => {
      if (active) {
        resizeCanvas();
      }
    });

  resizeObserver.observe(deviceWrap);


  function destroy() {
    stop();

    resizeObserver.disconnect();

    layer.remove();
    editor.remove();
  }


  return {
    start,
    stop,
    setEditorEnabled,
    setScale,
    setAmplitude,
    setSpeed,
    setLayout,
    getLayout,
    getRhythms,
    getCurrentRhythm,
    isActive,
    destroy
  };
}
