// Only presentation changes with the language. Values stored with a puzzle stay untouched.
export const languages = { en: 'English', ja: '日本語', 'zh-CN': '中文' };
const preference = 'puzzle-locator.language';
export let locale = 'en';

function supported(value) {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

try {
  const stored = localStorage.getItem(preference);
  if (supported(stored)) locale = stored;
} catch {
  // Blocked storage should not prevent using the interface.
}

export function setLanguage(value) {
  if (!supported(value) || value === locale) return;
  locale = value;
  try {
    localStorage.setItem(preference, locale);
  } catch {
    // The current page still uses the selected language.
  }
  document.documentElement.lang = locale;
  document.dispatchEvent(new Event('puzzle-language'));
}

// Each phrase is defined alongside its view. The Chinese key is also the
// fallback for older saved messages. Placeholders can change order by locale.
export function translator(catalog) {
  return (source, values) => {
    const entry = Object.hasOwn(catalog, source) && catalog[source];
    const text = entry && locale !== 'zh-CN' ? entry[locale === 'ja' ? 1 : 0] : source;
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (match, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : match,
    );
  };
}

const names = translator({
  东京夜景: ['Tokyo Night', '東京の夜景'],
  东京铁塔: ['Tokyo Tower', '東京タワー'],
  街区灯火: ['City lights', '街の明かり'],
  实拍窗格: ['Window lights', '窓の明かり'],
  蓝色单片: ['Blue piece', '青いピース'],
  左下街区: ['Lower-left block', '左下の街並み'],
  左侧实拍: ['Left photo', '左の写真'],
  右侧实拍: ['Right photo', '右の写真'],
  不相关的标题: ['Unrelated title', '別のタイトル'],
});

export function displayName(item, project = item) {
  if (!project?.demo || item.sampleKey === null) return item.name;
  return names(item.name);
}

const cellText = translator({
  '{row} 行 · {col} 列': ['R{row} · C{col}', '{row} 行 · {col} 列'],
  '补拍 {n}': ['Photo {n}', '追加 {n}'],
  主图: ['Main', '全体'],
});
export function cellName(cell) {
  return cellText('{row} 行 · {col} 列', cell);
}
export function viewName(index) {
  return index ? cellText('补拍 {n}', { n: index }) : cellText('主图');
}
