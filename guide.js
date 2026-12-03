"use strict";

// Set this to the deployed workers.dev origin to enable the guide on GitHub Pages.
const guideWorkerOrigin = "https://atlas-1941-guide.history-site.workers.dev";
const guidePagesOrigin = "https://gaunt123.github.io";

const guideForm = document.getElementById("guide-form");
const guideCity = document.getElementById("guide-city");
const guideMonth = document.getElementById("guide-month");
const guideStatus = document.getElementById("guide-status");
const guideResult = document.getElementById("guide-result");
const guideAnswer = document.getElementById("guide-answer");
const guideTitle = document.getElementById("guide-result-title");
const guideSources = document.getElementById("guide-sources");
let guideRequest;

function resetGuide() {
  guideRequest?.abort();
  guideRequest = undefined;
  guideStatus.textContent = "";
  guideResult.hidden = true;
  guideForm.removeAttribute("aria-busy");
}

function offlineSources(city) {
  if (city === "moscow") {
    return [{ label: "Хроника Московской битвы", href: "https://www.prlib.ru/history/2002744" }];
  }
  const link = document.getElementById(city).querySelector(".dossier-text a");
  return [
    { label: "Досье города на портале", href: `#${city}` },
    { label: link.textContent, href: link.href },
  ];
}

function showGuideResult(title, text, sources) {
  guideTitle.textContent = title;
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

guideForm.addEventListener("change", resetGuide);
document.addEventListener("atlas-city", (event) => {
  if (guideCity.value !== event.detail) {
    guideCity.value = event.detail;
    resetGuide();
  }
});

guideForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  resetGuide();
  const city = guideCity.value;
  const month = guideMonth.value;
  const title = `${guideCity.selectedOptions[0].textContent}, ${guideMonth.selectedOptions[0].textContent.toLowerCase()}`;
  const onGitHubPages = location.origin === guidePagesOrigin;
  if (location.protocol === "file:" || (onGitHubPages && !guideWorkerOrigin)) {
    guideStatus.textContent = onGitHubPages
      ? "ИИ-гид пока не подключён к Cloudflare."
      : "Для ответа ИИ откройте портал через Cloudflare Worker.";
    showGuideResult(title, "Исторические материалы по городу можно открыть ниже.", offlineSources(city));
    return;
  }
  const request = new AbortController();
  guideRequest = request;
  guideForm.setAttribute("aria-busy", "true");
  guideStatus.textContent = "Готовлю справку…";
  try {
    const params = new URLSearchParams({ city, month });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)]);
    const endpoint = new URL("/api/guide", onGitHubPages ? guideWorkerOrigin : location.origin);
    endpoint.search = params.toString();
    const response = await fetch(endpoint, { signal, credentials: "omit" });
    if (!response.ok) throw new Error("Guide service unavailable");
    const result = await response.json();
    if (guideRequest !== request) return;
    if (result.mode === "missing") {
      const available = [...guideMonth.options].filter((option) => result.available.includes(option.value));
      const labels = available.map((option) => option.textContent.toLowerCase()).join(", ");
      guideStatus.textContent = "Справка за выбранный месяц отсутствует.";
      showGuideResult(title, `${result.text} Материалы есть за следующие месяцы: ${labels}.`, offlineSources(city));
    } else {
      guideStatus.textContent = result.mode === "ai" ? "Ответ ИИ по материалам атласа" : "ИИ сейчас недоступен. Показана справка из материалов атласа.";
      showGuideResult(title, result.text, result.sources);
    }
  } catch {
    if (guideRequest !== request) return;
    guideStatus.textContent = "Не удалось получить ответ гида.";
    showGuideResult(title, "Попробуйте снова или откройте исторические материалы по городу.", offlineSources(city));
  } finally {
    if (guideRequest === request) {
      guideRequest = undefined;
      guideForm.removeAttribute("aria-busy");
    }
  }
});

guideForm.hidden = false;
