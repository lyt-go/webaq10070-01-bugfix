import { sanitizeBulletinHtml, hasReadableBody } from './bulletin.js';

// 现场简报的本地存储：草稿与对外发布记录分开存放。
// - DRAFT_KEY     编辑台草稿（含校对备注），每次保存都会写入，重开可取回。
// - PUBLISHED_KEY 对外生效的发布记录 { body, revision, publishedAt }，
//                 只有保存出可阅读正文时才会更新，读者入口只读这一份。
// - LEGACY_KEY    旧版单键存储，首次打开时自动迁移。
export const DRAFT_KEY = 'field-bulletin:draft';
export const PUBLISHED_KEY = 'field-bulletin:published';
const LEGACY_KEY = 'field-bulletin';

export const DEFAULT_BODY = '<p>北岭步道开放</p>';

function store() {
  return window.localStorage;
}

function makeRecord(body, revision) {
  return { body, revision, publishedAt: new Date().toISOString() };
}

function writePublished(record) {
  store().setItem(PUBLISHED_KEY, JSON.stringify(record));
  return record;
}

// 迁移旧键并补齐初始数据；幂等，编辑台与读者入口打开时都可调用。
export function ensureBulletinStore() {
  const legacy = store().getItem(LEGACY_KEY);
  if (legacy !== null) {
    if (store().getItem(DRAFT_KEY) === null) store().setItem(DRAFT_KEY, legacy);
    if (store().getItem(PUBLISHED_KEY) === null) {
      // 旧键里若是可发布正文就继续作为对外简报，只有校对备注则回到默认简报。
      const body = hasReadableBody(legacy) ? sanitizeBulletinHtml(legacy) : DEFAULT_BODY;
      writePublished(makeRecord(body, 1));
    }
    store().removeItem(LEGACY_KEY);
  }
  if (store().getItem(DRAFT_KEY) === null) store().setItem(DRAFT_KEY, DEFAULT_BODY);
  if (store().getItem(PUBLISHED_KEY) === null) writePublished(makeRecord(DEFAULT_BODY, 1));
}

export function loadDraft() {
  ensureBulletinStore();
  return store().getItem(DRAFT_KEY) ?? DEFAULT_BODY;
}

export function loadPublished() {
  ensureBulletinStore();
  try {
    const record = JSON.parse(store().getItem(PUBLISHED_KEY));
    if (record && typeof record.body === 'string' && Number.isInteger(record.revision)) {
      return record;
    }
  } catch {
    // 记录损坏时回到默认简报
  }
  return writePublished(makeRecord(DEFAULT_BODY, 1));
}

// 保存草稿，并在草稿含可阅读正文时把它发布出去。
// 返回 { published, record }：published 表示本次保存是否实际对外发布，
// record 是发布完成后当前对外生效的记录（未发布时即原记录）。
export function saveDraftAndPublish(text) {
  store().setItem(DRAFT_KEY, text);
  const live = loadPublished();
  if (!hasReadableBody(text)) {
    return { published: false, record: live };
  }
  const record = writePublished({
    body: sanitizeBulletinHtml(text),
    revision: live.revision + 1,
    publishedAt: new Date().toISOString(),
  });
  return { published: true, record };
}

function formatTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// 一次发布的可核对标识：版本号 + 发布时间，编辑台与读者入口显示同一串。
export function formatPublishedMeta(record) {
  return `第 ${record.revision} 版 · ${formatTime(record.publishedAt)}`;
}

// 其他窗口发布新版时回调（storage 事件只在别的窗口触发）。
export function onPublishedChange(callback) {
  window.addEventListener('storage', (event) => {
    if (event.key === PUBLISHED_KEY || event.key === null) callback();
  });
}
