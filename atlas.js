"use strict";

const byId = (id) => document.getElementById(id);
const mapWindow = byId("map-window");
const mapLayer = byId("map-layer");
const markerLayer = byId("markers");
const entry = byId("city-entry");
const connection = byId("connection");
const loupe = byId("loupe");
const loupeScene = byId("loupe-scene");
const loupeButton = byId("loupe-toggle");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const types = {
  free: { label: "Освобождение", shape: "disc" },
  defense: { label: "Оборона", shape: "diamond" },
  capital: { label: "Столица", shape: "triangle" },
};

const cities = [...document.querySelectorAll(".dossiers details")].map((detail) => ({
  ...detail.dataset,
  id: detail.id,
  name: detail.querySelector("summary span").textContent,
}));
const capital = {
  id: "moscow", name: "Москва", lat: 55.75, lon: 37.62,
  date: "1941-10-20", label: "20 октября 1941", kind: "capital",
  sector: "Столица", place: "Осадное положение",
  summary: "Москва была введена на осадное положение. Города атласа находились на её ближних и дальних подступах.",
};
const locations = [...cities, capital];
const point = ({ lat, lon }) => [
  Math.round(145 + (lon - 35.55) * 260),
  Math.round(45 + (56.43 - lat) * 275),
];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
let selected = 0;
let scale = 1;
let offsetX = 0;
let offsetY = 0;
let drag;
let preventMarkerClick = false;
let loupePoint;
let loupeTarget;
let loupeFrame;
let pointerOverMap = false;

function drawConnection(city) {
  const [x, y] = point(city);
  const [endX, endY] = point(capital);
  connection.setAttribute("d", city === capital ? "" :
    `M${x} ${y} Q${(x + endX) / 2 + 12} ${(y + endY) / 2 - 46} ${endX} ${endY}`);
  const previous = connection.getAnimations();
  previous.forEach((animation) => animation.cancel());
  if (!reduceMotion.matches) {
    connection.animate([{ opacity: 0, strokeDashoffset: .23 }, { opacity: .72, strokeDashoffset: 0 }], 680);
  }
}

function selectCity(index, animate = true) {
  selected = (index + locations.length) % locations.length;
  const city = locations[selected];
  locations.forEach((place, i) => place.marker.setAttribute("aria-pressed", String(i === selected)));
  byId("entry-title").textContent = city.name;
  byId("entry-type").textContent = types[city.kind].label;
  const time = byId("entry-date");
  time.dateTime = city.date;
  time.textContent = city.label;
  byId("entry-sector").textContent = city.sector;
  byId("entry-place").textContent = city.place;
  byId("entry-summary").textContent = city.summary;
  const link = byId("entry-link");
  link.href = city === capital ? "#chronology" : `#${city.id}`;
  link.textContent = city === capital ? "К хронологии" : "Открыть досье";
  drawConnection(city);
  if (!pointerOverMap) parkLoupe();
  if (animate && !reduceMotion.matches) {
    for (const panel of [entry.querySelector(".entry-head"), entry.querySelector(".entry-body")]) {
      panel.getAnimations().forEach((animation) => animation.cancel());
      panel.animate([{ opacity: .52, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }], 280);
    }
  }
}

for (const [index, city] of locations.entries()) {
  const marker = document.createElement("button");
  const [x, y] = point(city);
  marker.type = "button";
  marker.className = "marker";
  marker.dataset.city = city.id;
  marker.style.left = `${x / 960 * 100}%`;
  marker.style.top = `${y / 720 * 100}%`;
  marker.style.setProperty("--order", index);
  marker.setAttribute("aria-pressed", "false");
  marker.setAttribute("aria-controls", "city-entry");
  const pin = document.createElement("span");
  pin.className = "pin";
  pin.setAttribute("aria-hidden", "true");
  const symbol = document.createElement("i");
  symbol.className = `symbol ${types[city.kind].shape}`;
  pin.append(symbol);
  const label = document.createElement("span");
  label.className = "pin-label";
  label.textContent = city.name;
  marker.append(pin, label);
  marker.addEventListener("click", () => {
    if (!preventMarkerClick) selectCity(index);
  });
  city.marker = marker;
  markerLayer.append(marker);
}

function paintLoupe(x, y) {
  const width = mapWindow.clientWidth;
  const height = mapWindow.clientHeight;
  const diameter = loupe.offsetWidth;
  const centerX = clamp(x, diameter / 2, width - diameter / 2);
  const centerY = clamp(y, diameter / 2, height - diameter / 2);
  const border = loupe.clientLeft;
  const radius = loupe.clientWidth / 2;
  const magnification = 1.9;
  loupe.style.transform = `translate(${centerX - radius - border}px,${centerY - radius - border}px)`;
  loupeScene.style.width = `${width}px`;
  loupeScene.style.height = `${height}px`;
  loupeScene.style.transform = `translate(${radius - (centerX - offsetX) * magnification}px,${radius - (centerY - offsetY) * magnification}px) scale(${scale * magnification})`;
}

function moveLoupe(timestamp) {
  if (loupe.hidden) {
    loupeFrame = undefined;
    return;
  }
  const elapsed = Math.min(timestamp - loupePoint.time, 48);
  const easing = 1 - Math.exp(-elapsed / 45);
  const dx = loupeTarget.x - loupePoint.x;
  const dy = loupeTarget.y - loupePoint.y;
  if (Math.hypot(dx, dy) < .35) {
    loupePoint = { ...loupeTarget, time: timestamp };
    loupeFrame = undefined;
  } else {
    loupePoint = { x: loupePoint.x + dx * easing, y: loupePoint.y + dy * easing, time: timestamp };
    loupeFrame = requestAnimationFrame(moveLoupe);
  }
  paintLoupe(loupePoint.x, loupePoint.y);
}

function aimLoupe(x, y, immediate = false) {
  if (loupe.hidden) return;
  loupeTarget = { x, y };
  if (!loupePoint || immediate || reduceMotion.matches) {
    loupePoint = { x, y, time: performance.now() };
    paintLoupe(x, y);
  } else if (loupeFrame === undefined) {
    loupePoint.time = performance.now();
    loupeFrame = requestAnimationFrame(moveLoupe);
  }
}

function parkLoupe(immediate = false) {
  const length = connection.getTotalLength();
  const position = length > 0
    ? connection.getPointAtLength(length * .36)
    : { x: 620, y: 205 };
  const x = position.x / 960 * mapWindow.clientWidth * scale + offsetX;
  const y = position.y / 720 * mapWindow.clientHeight * scale + offsetY;
  aimLoupe(x, y, immediate);
}

function renderMap() {
  const width = mapWindow.clientWidth;
  const height = mapWindow.clientHeight;
  offsetX = clamp(offsetX, width * (1 - scale), 0);
  offsetY = clamp(offsetY, height * (1 - scale), 0);
  mapLayer.style.transform = `translate(${offsetX}px,${offsetY}px) scale(${scale})`;
  markerLayer.style.setProperty("--pin-scale", 1 / scale);
  mapWindow.classList.toggle("is-pannable", scale > 1);
  if (!pointerOverMap) parkLoupe(true);
  else if (!loupe.hidden && loupePoint) paintLoupe(loupePoint.x, loupePoint.y);
}

function setZoom(next, x = mapWindow.clientWidth / 2, y = mapWindow.clientHeight / 2) {
  const newScale = clamp(next, 1, 2.45);
  offsetX = x - (x - offsetX) * newScale / scale;
  offsetY = y - (y - offsetY) * newScale / scale;
  scale = newScale;
  renderMap();
}

function locateCity(city) {
  if (scale === 1) return;
  const [x, y] = point(city);
  offsetX = mapWindow.clientWidth * (0.5 - x / 960 * scale);
  offsetY = mapWindow.clientHeight * (0.5 - y / 720 * scale);
  renderMap();
}

mapWindow.addEventListener("wheel", (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const bounds = mapWindow.getBoundingClientRect();
  setZoom(scale - Math.sign(event.deltaY) * .17, event.clientX - bounds.left, event.clientY - bounds.top);
}, { passive: false });

mapWindow.addEventListener("pointerdown", (event) => {
  if (scale === 1 || event.button !== 0 || !event.isPrimary) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, offsetX, offsetY };
  preventMarkerClick = false;
});
mapWindow.addEventListener("pointermove", (event) => {
  if (drag?.id === event.pointerId) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (preventMarkerClick || Math.hypot(dx, dy) > 5) {
      if (!preventMarkerClick) mapWindow.setPointerCapture(event.pointerId);
      preventMarkerClick = true;
      mapLayer.classList.add("dragging");
      offsetX = drag.offsetX + dx;
      offsetY = drag.offsetY + dy;
      renderMap();
    }
  }
  if (!loupe.hidden && event.pointerType !== "touch") {
    pointerOverMap = true;
    const bounds = mapWindow.getBoundingClientRect();
    aimLoupe(event.clientX - bounds.left, event.clientY - bounds.top);
  }
});
function endDrag() {
  drag = undefined;
  mapLayer.classList.remove("dragging");
  setTimeout(() => { preventMarkerClick = false; }, 0);
}
mapWindow.addEventListener("pointerup", endDrag);
mapWindow.addEventListener("pointercancel", endDrag);
mapWindow.addEventListener("pointerleave", () => {
  if (!preventMarkerClick) endDrag();
  pointerOverMap = false;
  parkLoupe();
});

loupeButton.addEventListener("click", () => {
  loupe.hidden = !loupe.hidden;
  loupeButton.setAttribute("aria-pressed", String(!loupe.hidden));
  if (!loupe.hidden) parkLoupe(true);
});

for (const [id, delta] of [["previous", -1], ["next", 1]]) {
  const button = byId(id);
  button.hidden = false;
  button.addEventListener("click", () => {
    selectCity(selected + delta);
    locateCity(locations[selected]);
  });
}
byId("explore").addEventListener("click", (event) => {
  event.preventDefault();
  mapWindow.scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "nearest" });
  locations[selected].marker.focus({ preventScroll: true });
});

const filters = byId("filters");
filters.hidden = false;
filters.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-filter]");
  if (!button) return;
  const filter = button.dataset.filter;
  filters.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  document.querySelectorAll(".timeline li").forEach((row) => {
    row.hidden = filter !== "all" && row.dataset.phase !== filter;
  });
});

document.querySelector(".timeline").addEventListener("click", (event) => {
  const link = event.target.closest("[data-map-city]");
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const index = locations.findIndex((city) => city.id === link.dataset.mapCity);
  if (index < 0) return;
  event.preventDefault();
  selectCity(index);
  locateCity(locations[index]);
  locations[index].marker.focus({ preventScroll: true });
  mapWindow.scrollIntoView({ block: "nearest", behavior: reduceMotion.matches ? "instant" : "smooth" });
});

function openLinkedDossier() {
  const city = cities.find((item) => `#${item.id}` === location.hash);
  if (city) byId(city.id).open = true;
}
document.addEventListener("click", (event) => {
  const hash = event.target.closest("a")?.getAttribute("href");
  const city = cities.find((item) => `#${item.id}` === hash);
  if (city) byId(city.id).open = true;
});
window.addEventListener("hashchange", openLinkedDossier);
new ResizeObserver(renderMap).observe(mapWindow);
mapLayer.querySelector(".terrain").src = "survey-interactive.svg";
document.querySelector(".map-controls").hidden = false;
selectCity(0, false);
renderMap();
openLinkedDossier();

const scanViewer = byId("scan-viewer");
const scanImage = byId("scan-image");
let scanTrigger;
byId("archive").addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="documents/"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !scanViewer.showModal) return;
  event.preventDefault();
  scanTrigger = link;
  scanImage.src = link.href;
  scanImage.alt = link.querySelector("img")?.alt ?? link.textContent.trim();
  scanViewer.showModal();
});
scanViewer.addEventListener("close", () => {
  scanImage.removeAttribute("src");
  scanTrigger?.focus({ preventScroll: true });
});

const quizQuestions = [
  ["На каком направлении началось германское наступление 30 сентября 1941 года?", ["На тульском", "На брянском", "На клинском"], 1, "battle-start"],
  ["Кто командовал 316-й стрелковой дивизией, сражавшейся на Волоколамском направлении?", ["Виктор Полосухин", "Анатолий Горшков", "Иван Панфилов"], 2, "panfilov"],
  ["Какой канал пересекли немецкие части у Яхромы?", ["Москва-Волга", "Волго-Донский", "Беломорско-Балтийский"], 0, "canal"],
  ["В ночь на какое число советские части вошли в Клин?", ["На 11 декабря", "На 15 декабря", "На 20 декабря"], 1, "klin-date"],
  ["Когда советские войска освободили Истру?", ["5 декабря", "15 декабря", "11 декабря"], 2, "istra-date"],
  ["Какая дивизия оборонялась на Бородинском поле в октябре 1941 года?", ["32-я стрелковая", "316-я стрелковая", "82-я мотострелковая"], 0, "borodino"],
  ["Какая река стала важным рубежом у Наро-Фоминска?", ["Лама", "Нара", "Упа"], 1, "nara"],
  ["Какая армия прикрывала южные подступы к Москве в районе Серпухова?", ["16-я армия", "33-я армия", "49-я армия"], 2, "army49"],
  ["Кто командовал Тульским рабочим полком?", ["Анатолий Горшков", "Иван Панфилов", "Виктор Полосухин"], 0, "gorshkov"],
  ["Войска какого фронта первыми перешли в контрнаступление?", ["Калининского", "Западного", "Брянского"], 0, "counteroffensive"],
];
const quizForm = byId("quiz-form");
const quizLegend = byId("quiz-question");
const quizOptions = byId("quiz-options");
const quizFeedback = byId("quiz-feedback");
const quizSubmit = byId("quiz-submit");
const quizResult = byId("quiz-result");
const quizReturn = document.createElement("button");
quizReturn.type = "button";
quizReturn.className = "key quiz-return";
quizReturn.textContent = "Вернуться к вопросу";
let questionIndex = 0;
let correctFirstTry = 0;
let attemptedWrong = false;
let confirmed = false;
let highlighted;

function focusAndScroll(element) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "center", behavior: reduceMotion.matches ? "instant" : "smooth" });
}

function clearQuizHint() {
  highlighted?.classList.remove("is-highlighted");
  highlighted = undefined;
  quizReturn.remove();
}

function renderQuestion() {
  clearQuizHint();
  attemptedWrong = false;
  confirmed = false;
  const [question, options] = quizQuestions[questionIndex];
  byId("quiz-progress").textContent = `Вопрос ${questionIndex + 1} из ${quizQuestions.length}`;
  quizLegend.textContent = question;
  quizOptions.replaceChildren(...options.map((text, index) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "answer";
    input.value = index;
    input.required = true;
    label.append(input, document.createTextNode(text));
    return label;
  }));
  quizFeedback.textContent = "";
  quizSubmit.textContent = "Проверить ответ";
}

quizReturn.addEventListener("click", () => {
  focusAndScroll(quizLegend);
});

quizForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (confirmed) {
    questionIndex += 1;
    if (questionIndex === quizQuestions.length) {
      quizForm.hidden = true;
      quizResult.hidden = false;
      const score = byId("quiz-score");
      score.textContent = `${correctFirstTry} из ${quizQuestions.length} с первой попытки`;
      focusAndScroll(score);
    } else {
      renderQuestion();
      focusAndScroll(quizLegend);
    }
    return;
  }

  const answer = new FormData(quizForm).get("answer");
  if (answer === null) return;
  const [, , correct, passage] = quizQuestions[questionIndex];
  if (Number(answer) !== correct) {
    attemptedWrong = true;
    quizFeedback.textContent = "Ответ неверный. Прочитайте выделенное предложение и попробуйте ещё раз.";
    highlighted = byId(`answer-${passage}`);
    const dossier = highlighted.closest("details");
    if (dossier) dossier.open = true;
    if (highlighted.closest("li[hidden]")) filters.querySelector('[data-filter="all"]').click();
    highlighted.classList.add("is-highlighted");
    highlighted.after(quizReturn);
    focusAndScroll(highlighted);
    return;
  }

  if (!attemptedWrong) correctFirstTry += 1;
  clearQuizHint();
  confirmed = true;
  quizOptions.querySelectorAll("input").forEach((input) => { input.disabled = true; });
  quizFeedback.textContent = "Верно.";
  quizSubmit.textContent = questionIndex + 1 === quizQuestions.length ? "Показать результат" : "Следующий вопрос";
});

byId("quiz-restart").addEventListener("click", () => {
  questionIndex = 0;
  correctFirstTry = 0;
  quizResult.hidden = true;
  quizForm.hidden = false;
  renderQuestion();
  focusAndScroll(quizLegend);
});

renderQuestion();
quizForm.hidden = false;
