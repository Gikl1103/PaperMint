let activeTab = 'studio';
function selectTab(tab, focus = true) {
  if (!['studio', 'batch', 'verify'].includes(tab)) return;
  if (V.busy || Studio.busy || Batch.working || samplePending) {
    say('处理完当前文件后可以切换工作区。');
    return;
  }
  activeTab = tab;
  for (const b of all('[data-tab]')) {
    b.setAttribute('aria-selected', b.dataset.tab === tab);
    $(b.dataset.tab).hidden = b.dataset.tab !== tab;
  }
  if (focus) window.scrollTo(0, 0);
  if (tab === 'verify') drawVerify();
}
function showGuide() {
  popup(
    'PaperMint 使用指南',
    `<div class="prose">
 <p>三个工作区独立保留当前选择。结束工作前请导出文件。关闭窗口后原稿列表和修改历史会清空。</p>
 <h3>合并、拆分与重新排页</h3>
 <ol><li>拖入 PDF 或 JPG、PNG 照片。每张照片自动排成横向或纵向 A4。文件标签可以选中该来源的所有页。选页输入框使用当前页面下方的序号。按 Shift 可连续选择。</li>
 <li>拖动缩略图或点前移、后移。复制的页面和空白页会插在选区后。点击「只留所选」即可提取页面，然后预览导出。更多菜单支持逐页拆分与反转。撤销和重做可用 Ctrl+Z、Ctrl+Y。</li>
 <li>「两页拼一面」和「折页小册子」都使用横向 A4。8 页小册子的第一张正面排 8、1，背面排 2、7。请按实际大小、横向双面短边翻页打印一张检查，关闭跳过空白和二次拼版。</li></ol>
 <h3>备课分印</h3><ol><li>在「人数与星期」设定每个年级的日期和人数。建议把文件命名为「上课日期_年级_学科_具体内容_学生卷.pdf」。文件名日期优先，缺失时按选定周和星期推算，无法判断时需要手动核对。</li>
 <li>检查分组后导出完整 ZIP，学生与教师分别装入目录。每份已按人数复制，每个合并文件只印一遍。双面时不要跳过空白页。过滤列表不会自动取消其他勾选。</li>
 <li>「只发学生卷」仅打包选中的学生 PDF，先检测常见答案标记。扫描件、隐含答案、手写痕迹与个人信息必须自己检查。完整包与设置文件含原件名称等信息，建议只留在本机。</li></ol>
 <h3>改卷比对</h3><ol><li>选择改前和改后文件。可按题号定位或手动框选允许变化的区域。请保留页码、题号和其他题目的保护。</li><li>教师版可另行指定范围。逐页显示可见差异，题意与答案是否正确仍需人工复核。导出的 HTML 报告含页面缩略图。</li></ol>
 <h3>支持范围</h3><p>只处理来源可信的普通 PDF 和照片。原件仅读取。合并不会保留数字签名、书签、附件与表单交互。整理页中的注释或特殊单位页面可能按打印外观转成图像。请勿将本工具当作隐私涂黑或安全清理工具。本机仅记住你保存的分印设置。若浏览器限制多文件保存，可用 ZIP 一次导出。</p>
 <p>PaperMint 1.0.0　·　MIT　·　PDF.js 5.6.205 与 pdf-lib 1.17.1</p>
 </div>`,
    'large',
  );
}
function startPaper() {
  const label = {
    studio: ['sort', '页面整理'],
    batch: ['printer', '备课分印'],
    verify: ['verify', '改卷比对'],
  };
  for (const b of all('[data-tab]')) {
    const id = b.dataset.tab,
      [symbol, name] = label[id];
    b.innerHTML = icon(symbol) + name;
    b.onclick = () => selectTab(id);
  }
  $('licenses').onclick = downloadNotices;
  $('info').onclick = showGuide;
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
  if (
    !globalThis.crypto?.subtle ||
    typeof DecompressionStream === 'undefined' ||
    typeof Promise.withResolvers !== 'function'
  ) {
    $('engine').hidden = false;
    $('engine').innerHTML = info(
      '当前浏览器缺少离线 PDF 所需组件。请使用最新版 Edge 或 Chrome 打开本地文件。',
      'warn',
    );
  }
  mountStudio();
  initBatch();
  initVerify();
  selectTab({ '#verify': 'verify', '#batch': 'batch' }[location.hash] || 'studio', false);
}
startPaper();
