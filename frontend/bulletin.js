const allowed = new Set(['P', 'EM', 'STRONG', 'BR']);
function copyContent(node) {
  if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.data);
  const result = allowed.has(node.nodeName) ? document.createElement(node.nodeName.toLowerCase()) : document.createDocumentFragment();
  for (const child of node.childNodes) result.append(copyContent(child));
  return result;
}
// 解析草稿 HTML，只保留可发布的正文（段落、强调、换行与文字）。
// 校对备注写成 HTML 注释 <!-- 校对：... -->，注释节点不会进入结果。
function parsePublishable(text) {
  const input = document.createElement('template');
  input.innerHTML = text;
  return copyContent(input.content);
}
export function renderBulletin(article, text) {
  article.replaceChildren(parsePublishable(text));
}
// 返回清理后的可发布正文 HTML（不含校对备注），用于写入发布记录。
export function sanitizeBulletinHtml(text) {
  const holder = document.createElement('div');
  holder.append(parsePublishable(text));
  return holder.innerHTML;
}
// 判断清理后是否还有可阅读正文；只有校对备注（注释）或空白时返回 false。
export function hasReadableBody(text) {
  const holder = document.createElement('div');
  holder.append(parsePublishable(text));
  return holder.textContent.trim().length > 0;
}
