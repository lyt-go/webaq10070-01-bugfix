import { renderBulletin } from './bulletin.js';
import {
  ensureBulletinStore,
  loadPublished,
  formatPublishedMeta,
  onPublishedChange,
} from './bulletin-store.js';

ensureBulletinStore();

const article = document.querySelector('#bulletin');
const meta = document.querySelector('#bulletin-meta');

// 读者入口只展示对外生效的发布记录：同一份记录，刷新与打印都是它。
function renderLive() {
  const record = loadPublished();
  renderBulletin(article, record.body);
  meta.textContent = formatPublishedMeta(record);
}

renderLive();
onPublishedChange(renderLive);
