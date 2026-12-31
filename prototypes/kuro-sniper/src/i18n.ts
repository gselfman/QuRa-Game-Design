import en from "./locales/en";
import es from "./locales/es";
import pt from "./locales/pt";
import de from "./locales/de";
import fr from "./locales/fr";
import zh from "./locales/zh";
import { SOURCE_PHRASES, type LocaleDictionary } from "./locales/source";
import { EXTRA, EXTRA_PHRASES } from "./locales/extra";

export type LocaleCode = "ru" | "en" | "es" | "pt" | "de" | "fr" | "zh";
type Selection = LocaleCode | "auto";
type Original = { source: string; last: string };
const supported: LocaleCode[] = ["ru", "en", "es", "pt", "de", "fr", "zh"];
const dictionaries: Partial<Record<LocaleCode, LocaleDictionary>> = {
  en: { ...en, ...EXTRA.en },
  es: { ...es, ...EXTRA.es },
  pt: { ...pt, ...EXTRA.pt },
  de: { ...de, ...EXTRA.de },
  fr: { ...fr, ...EXTRA.fr },
  zh: { ...zh, ...EXTRA.zh },
};
const storageKey = "ks-language";
const htmlLocales: Record<LocaleCode, string> = {
  ru: "ru",
  en: "en",
  es: "es",
  pt: "pt-BR",
  de: "de",
  fr: "fr",
  zh: "zh-CN",
};
const nativeNames: Record<LocaleCode, string> = {
  ru: "Русский",
  en: "English",
  es: "Español",
  pt: "Português (Brasil)",
  de: "Deutsch",
  fr: "Français",
  zh: "简体中文",
};
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Matching Cyrillic word boundaries also permits units next to numbers: 100м.
let sorted: string[] = [];
let phrasePattern = /$^/gu;
let sourceByLower = new Map<string, string>();
function reindexPhrases() {
  sorted = [
    ...new Set([
      ...SOURCE_PHRASES,
      ...EXTRA_PHRASES,
      ...Object.values(dictionaries).flatMap((dict) => Object.keys(dict || {})),
    ]),
  ].sort((a, b) => b.length - a.length);
  phrasePattern = new RegExp(
    "(^|[^А-ЯЁа-яё])(" + sorted.map(esc).join("|") + ")(?![А-ЯЁа-яё])",
    "giu",
  );
  sourceByLower = new Map(
    sorted.map((key) => [key.toLocaleLowerCase("ru"), key]),
  );
}
reindexPhrases();
const missing = new Set<string>();
const originals = new WeakMap<Text, Original>();
const attributes = new WeakMap<Element, Map<string, Original>>();
const translatedAttributes = ["aria-label", "title", "alt", "placeholder"];
const queue = new Set<Node>();
let locale: LocaleCode = "ru",
  selection: Selection = "auto",
  initialized = false,
  observer: MutationObserver | null = null,
  pending = false;

function normalize(code: string | null | undefined): LocaleCode | null {
  if (!code) return null;
  const short = code.replace("_", "-").toLowerCase().split("-")[0];
  return supported.includes(short as LocaleCode) ? (short as LocaleCode) : null;
}
function detected(): LocaleCode {
  for (const candidate of navigator.languages?.length
    ? navigator.languages
    : [navigator.language]) {
    const code = normalize(candidate);
    if (code) return code;
  }
  return "ru";
}
function initialSelection(): Selection {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "auto") return "auto";
    const code = normalize(saved);
    if (code) return code;
  } catch {}
  return "auto";
}
export function getLocale(): LocaleCode {
  return locale;
}
export function getLanguageSelection(): Selection {
  return selection;
}
export function getMissingTranslations() {
  return [...missing];
}
export function registerLocales(
  values: Partial<Record<LocaleCode, LocaleDictionary>>,
) {
  for (const [code, dict] of Object.entries(values))
    if (dict && supported.includes(code as LocaleCode) && code !== "ru")
      dictionaries[code as LocaleCode] = {
        ...dictionaries[code as LocaleCode],
        ...dict,
      };
  reindexPhrases();
  if (initialized) refresh();
}

// A safety net for newly introduced source words: never turn untranslated Russian
// into a false translation. Report it to QA and use a readable transliteration.
const letters: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};
function transliterate(text: string) {
  return [...text]
    .map((letter) => {
      const low = letter.toLowerCase(),
        value = letters[low];
      if (value === undefined) return letter;
      return letter === letter.toUpperCase()
        ? value.charAt(0).toUpperCase() + value.slice(1)
        : value;
    })
    .join("");
}
function translatePhrase(phrase: string): string {
  const key = sourceByLower.get(phrase.toLocaleLowerCase("ru")) || phrase;
  const dictionary = dictionaries[locale] || en;
  let value = dictionary[phrase] ?? dictionary[key] ?? en[phrase] ?? en[key];
  if (value === undefined) {
    if (/[А-ЯЁа-яё]/.test(phrase)) missing.add(phrase);
    return transliterate(phrase);
  }
  // Honor original heading capitalization while leaving mixed-case product names.
  if (/[А-ЯЁа-яё]/.test(phrase) && phrase === phrase.toLocaleUpperCase("ru"))
    value = value.toLocaleUpperCase(htmlLocales[locale]);
  else if (phrase !== key && phrase === phrase.toLocaleLowerCase("ru"))
    value =
      value.charAt(0).toLocaleLowerCase(htmlLocales[locale]) + value.slice(1);
  return value;
}
export function tr(text: string): string {
  if (locale === "ru" || !text) return text;
  let result = text.replace(
    phrasePattern,
    (_match, prefix: string, phrase: string) =>
      prefix + translatePhrase(phrase),
  );
  // New dynamic phrases are visible to QA instead of silently leaking Cyrillic.
  result = result.replace(/[А-ЯЁа-яё]+/g, (word) => {
    missing.add(word);
    return transliterate(word);
  });
  return result;
}
function ignored(element: Element | null): boolean {
  return !!element?.closest(
    "script,style,noscript,code,pre,textarea,[data-i18n-ignore]",
  );
}
function translateText(node: Text) {
  if (ignored(node.parentElement) || !node.nodeValue?.trim()) return;
  const current = node.nodeValue,
    previous = originals.get(node);
  const source =
    previous && current === previous.last ? previous.source : current;
  const value = tr(source);
  originals.set(node, { source, last: value });
  if (current !== value) node.nodeValue = value;
}
function translateAttributes(element: Element) {
  if (ignored(element)) return;
  let saved = attributes.get(element);
  if (!saved) {
    saved = new Map();
    attributes.set(element, saved);
  }
  for (const name of translatedAttributes) {
    const current = element.getAttribute(name);
    if (current === null) {
      saved.delete(name);
      continue;
    }
    const previous = saved.get(name),
      source =
        previous && current === previous.last ? previous.source : current,
      value = tr(source);
    saved.set(name, { source, last: value });
    if (current !== value) element.setAttribute(name, value);
  }
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    translateText(root as Text);
    return;
  }
  if (root instanceof Element) {
    if (ignored(root)) return;
    translateAttributes(root);
  }
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        if (node instanceof Element && ignored(node))
          return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    },
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateText(node as Text);
    else translateAttributes(node as Element);
  }
}
function connect() {
  observer?.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: translatedAttributes,
  });
}
function languagePicker() {
  const card = document.querySelector("#settings .settings-card");
  if (!card || document.getElementById("setting-language")) return;
  const label = document.createElement("label");
  label.className = "language-setting";
  label.dataset.i18nIgnore = "true";
  const caption = document.createElement("span");
  caption.className = "language-caption";
  caption.textContent = (
    {
      ru: "Язык",
      en: "Language",
      es: "Idioma",
      pt: "Idioma",
      de: "Sprache",
      fr: "Langue",
      zh: "语言",
    } as Record<string, string>
  )[locale];
  const select = document.createElement("select");
  select.id = "setting-language";
  select.setAttribute("aria-label", "Language");
  select.style.cssText =
    "max-width:230px;padding:10px 12px;border:1px solid rgba(238,226,183,.28);border-radius:8px;background:#25382e;color:#fff4d7;font:inherit;";
  const auto = document.createElement("option");
  auto.value = "auto";
  auto.textContent = "Auto · " + (navigator.language || "device");
  select.append(auto);
  for (const code of supported) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = nativeNames[code];
    select.append(option);
  }
  select.value = selection;
  select.addEventListener("change", () => setLocale(select.value));
  label.append(caption, select);
  card.append(label);
}
function flush() {
  pending = false;
  observer?.disconnect();
  try {
    languagePicker();
    for (const node of queue) if (node.isConnected) walk(node);
    queue.clear();
  } finally {
    connect();
  }
}
function schedule(node: Node) {
  queue.add(node);
  if (pending) return;
  pending = true;
  // Translation shares the browser's next paint, without queuing an observer loop.
  queueMicrotask(flush);
}
function refresh() {
  observer?.disconnect();
  try {
    document.documentElement.lang = htmlLocales[locale];
    languagePicker();
    walk(document.documentElement);
    const picker = document.getElementById(
      "setting-language",
    ) as HTMLSelectElement | null;
    if (picker) {
      picker.value = selection;
      picker.setAttribute(
        "aria-label",
        (
          {
            ru: "Язык",
            en: "Language",
            es: "Idioma",
            pt: "Idioma",
            de: "Sprache",
            fr: "Langue",
            zh: "语言",
          } as Record<string, string>
        )[locale],
      );
    }
    const caption = document.querySelector(".language-caption");
    if (caption)
      caption.textContent = (
        {
          ru: "Язык",
          en: "Language",
          es: "Idioma",
          pt: "Idioma",
          de: "Sprache",
          fr: "Langue",
          zh: "语言",
        } as Record<string, string>
      )[locale];
  } finally {
    connect();
  }
}
export function setLocale(code: string) {
  const normalized = code === "auto" ? "auto" : normalize(code) || "ru";
  selection = normalized;
  locale = selection === "auto" ? detected() : selection;
  missing.clear();
  try {
    localStorage.setItem(storageKey, selection);
  } catch {}
  if (initialized) refresh();
  dispatchEvent(
    new CustomEvent("languagechanged", { detail: { locale, selection } }),
  );
}
export function initI18n() {
  if (initialized) return;
  initialized = true;
  selection = initialSelection();
  locale = selection === "auto" ? detected() : selection;
  observer = new MutationObserver((records) => {
    for (const mutation of records) {
      if (mutation.type === "childList")
        for (const node of mutation.addedNodes) schedule(node);
      else schedule(mutation.target);
    }
    if (
      !document.getElementById("setting-language") &&
      document.querySelector("#settings .settings-card")
    )
      schedule(document.documentElement);
  });
  refresh();
  dispatchEvent(
    new CustomEvent("languagechanged", { detail: { locale, selection } }),
  );
  addEventListener("languagechange", () => {
    if (selection === "auto") setLocale("auto");
  });
}
