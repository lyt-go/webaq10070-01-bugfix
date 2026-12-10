import { renderBulletin } from './bulletin.js';
import {
  ensureBulletinStore,
  loadDraft,
  loadPublished,
  saveDraftAndPublish,
  formatPublishedMeta,
  onPublishedChange,
} from './bulletin-store.js';

ensureBulletinStore();

const draft = document.querySelector('#draft');
const article = document.querySelector('#published');
const saveStatus = document.querySelector('#save-status');
const liveMeta = document.querySelector('#live-meta');

// 阅读区只渲染对外生效的发布记录，与读者入口看到的是同一次发布。
function renderLive() {
  const record = loadPublished();
  renderBulletin(article, record.body);
  liveMeta.textContent = `当前对外生效：${formatPublishedMeta(record)}`;
}

// 重新打开时取回尚未发布的草稿（含校对备注）。
draft.value = loadDraft();
renderLive();

document.querySelector('#save').addEventListener('click', () => {
  const result = saveDraftAndPublish(draft.value);
  renderLive();
  if (result.published) {
    saveStatus.dataset.published = 'true';
    saveStatus.textContent = `本次保存：已对外发布为${formatPublishedMeta(result.record)}，读者入口现在显示这一版。`;
  } else {
    saveStatus.dataset.published = 'false';
    saveStatus.textContent = `本次保存：只存了草稿，没有对外发布（稿中只有校对备注，没有可阅读正文）。当前对外仍是${formatPublishedMeta(result.record)}，重新打开编辑台仍能取回这份草稿。`;
  }
});

// 另一个编辑窗口发布新版时，这里同步刷新，值班编辑能看出哪次发布已生效。
onPublishedChange(renderLive);
