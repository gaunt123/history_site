"use strict";

const guideWorkerOrigin = "https://atlas-1941-guide.history-site.workers.dev";
const guidePagesOrigin = "https://gaunt123.github.io";

const guideForm = document.getElementById("guide-form");
const guideQuestion = document.getElementById("guide-question");
const guideStatus = document.getElementById("guide-status");
const guideResult = document.getElementById("guide-result");
const guideAnswer = document.getElementById("guide-answer");
const guideSources = document.getElementById("guide-sources");
let guideRequest;

function resetGuide() {
  guideRequest?.abort();
  guideRequest = undefined;
  guideStatus.textContent = "";
  guideResult.hidden = true;
  guideForm.removeAttribute("aria-busy");
}

function showGuideResult(text, sources) {
  guideAnswer.textContent = text;
  const items = sources.map(({ label, href }) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.textContent = label;
    link.href = href;
    item.append(link);
    return item;
  });
  guideSources.querySelector("ul").replaceChildren(...items);
  guideSources.hidden = items.length === 0;
  guideResult.hidden = false;
}

guideQuestion.addEventListener("input", () => {
  guideQuestion.setCustomValidity("");
  resetGuide();
});

guideForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  resetGuide();
  const question = guideQuestion.value.trim();
  if (!question) {
    guideQuestion.setCustomValidity("Напишите вопрос для гида.");
    guideQuestion.reportValidity();
    return;
  }
  if (location.protocol === "file:") {
    guideStatus.textContent = "Для ответа ИИ откройте опубликованный портал.";
    showGuideResult("Материалы атласа доступны и без гида.", [{ label: "Архив портала", href: "#archive" }]);
    return;
  }
  const request = new AbortController();
  guideRequest = request;
  guideForm.setAttribute("aria-busy", "true");
  guideStatus.textContent = "Ищу в электронном архиве и материалах атласа…";
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)]);
    const endpoint = new URL("/api/guide", location.origin === guidePagesOrigin ? guideWorkerOrigin : location.origin);
    const response = await fetch(endpoint, { signal, credentials: "omit", method: "POST", body: question });
    const result = await response.json();
    if (guideRequest !== request) return;
    if (!response.ok && result.mode !== "unavailable") throw new Error();
    const statuses = {
      ai: result.online ? "Ответ ИИ с найденными архивными источниками" : "Ответ ИИ по материалам атласа",
      insufficient: "Ответ в материалах не найден.",
      unavailable: "Сервис ИИ временно недоступен.",
    };
    guideStatus.textContent = statuses[result.mode];
    showGuideResult(result.text, result.sources);
  } catch {
    if (guideRequest !== request) return;
    guideStatus.textContent = "Не удалось получить ответ гида.";
    showGuideResult("Попробуйте снова или откройте материалы атласа.", [{ label: "Архив портала", href: "#archive" }]);
  } finally {
    if (guideRequest === request) {
      guideRequest = undefined;
      guideForm.removeAttribute("aria-busy");
    }
  }
});

guideForm.hidden = false;
