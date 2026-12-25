Object.assign(iconPaths, {
  sort: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  rotate: 'M11 5a8 8 0 1 0 8 7M11 2l4 3-4 4M8 11h6v6H8z',
  undo: 'M8 5 3 10l5 5M4 10h10a6 6 0 0 1 6 6v3',
  redo: 'm16 5 5 5-5 5m4-5H10a6 6 0 0 0-6 6v3',
  trash: 'M4 6h16M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  copy: 'M9 8h11v13H9zM5 17H3V3h11v2',
  blank: 'M5 2h11l3 3v17H5ZM12 9v7m-3-3.5h6',
  down: 'M12 3v14m5-5-5 5-5-5M4 18v3h16v-3',
  move: 'm4 8 3-3-3-3m3 3H2m18 11-3 3 3 3m-3-3h5M3 14h7M14 10h7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
});
const minted = `<svg class="mintSheets" viewBox="0 0 240 154" aria-hidden="true" fill="none">
 <g transform="translate(34,32) rotate(-16 50 56)"><rect x="0" y="0" width="85" height="107" rx="8" fill="#fff3cf" stroke="#deba73" stroke-width="1.5"/>
 <path d="M13 24h36M13 35h49M13 46h52M13 56h48M13 66h26" stroke="#d9b975" stroke-width="3.5" stroke-linecap="round"/></g>
 <g transform="translate(120,26) rotate(13 43 54)"><rect width="85" height="111" rx="8" fill="#cbebdc" stroke="#62aa93" stroke-width="1.5"/>
 <path d="M13 25h42m-42 11h56m-56 11h45M13 58h56M13 69h49" stroke="#77bba3" stroke-width="3.5" stroke-linecap="round"/></g>
 <g transform="translate(73,12)"><rect x="3" y="6" width="99" height="126" rx="10" fill="#0b453c" opacity=".09"/>
 <rect width="99" height="126" rx="9" fill="white" stroke="#296a59" stroke-width="1.8"/>
 <rect x="14" y="14" width="35" height="9" rx="3" fill="#166853"/><path d="M15 34h69M15 43h49" stroke="#bed1c8" stroke-width="4.5" stroke-linecap="round"/>
 <rect x="14" y="56" width="71" height="35" rx="5" fill="#e1f5ee"/>
 <path d="m17 89 23-23 22 23" fill="#4bad8c"/><path d="m43 89 18-17 21 17" fill="#83d0af"/><circle cx="68" cy="66" r="6" fill="#f4bc5d"/>
 <path d="M15 103h57M15 112h38" stroke="#bed1c8" stroke-width="4" stroke-linecap="round"/></g>
 <circle cx="174" cy="116" r="20" fill="#145847" stroke="#f5fff9" stroke-width="3"/>
 <path d="M165 116h18m-9-9v18" stroke="white" stroke-linecap="round" stroke-width="3"/>
 <path d="M36 12v17m-8-9h16m166 62v11m-6-5h12" stroke="#4c987a" stroke-linecap="round" stroke-width="2.4"/>
 </svg>`;
function mountStudio() {
  const action = (op, label, i = '', cl = 'lite') => button(op, label, i, cl);
  const tile = (
    id,
    num,
    tag,
  ) => `<label class="modeOption"><input type="radio" name="outputMode" value="${id}" ${id === Studio.mode ? 'checked' : ''}>
 <span class="miniSheets ${id}">${num.map((i) => '<b>' + i + '</b>').join('')}</span><span><strong>${modes[id]}</strong><small>${tag}</small></span></label>`;
  $('studio').innerHTML =
    `<div id="studioWork" hidden><div class="busyRow"><span id="workText"></span><b id="workCount"></b><button id="stopStudio" class="text">取消</button></div><progress id="workMeter"></progress></div>
 <div id="studioInner">
 <div class="heading"><div><h1>整理 PDF</h1><p class="subhead" id="studioSummary">选页、合并、旋转、拼印，一次排好。</p></div>
 <div class="actions" id="pagesActions"><button id="freeSources" class="text" data-op="clear" hidden>清空原稿</button>${action('undo', '撤销', 'undo')}${action('redo', '重做', 'redo')}${action('add', '加文件', 'add', 'dark')}</div></div>
 <div class="mintGrid"><div class="leftStage" id="studioDrop">
 <div id="welcome">
 <div class="emptySheet">${minted}<h2>拖入 PDF 或照片</h2>
 <p>JPG 和 PNG 自动排成 A4，与 PDF 一起整理</p>
 <div class="actions">${action('add', '选择文件', 'folder', 'dark cta')}${action('demo', '试用样例', 'eye', 'lite cta')}</div>
 <small>单份 PDF 110 MB 以内，照片 30 MB 以内，合计最多 500 页</small></div>
 <div class="shortcuts">
 <button data-open="batch"><span class="shortcutIcon">${icon('printer')}</span><span><b>学生卷和教师版分开印</b><small>按人数展开份数，奇数页自动补白</small></span>${icon('arrow')}</button>
 <button data-open="verify"><span class="shortcutIcon warm">${icon('verify')}</span><span><b>检查改题时有没有误改</b><small>指定修改范围，定位区域外的差异</small></span>${icon('arrow')}</button></div>
 </div>
 <div id="board" class="card">
 <div id="fileChips"></div>
 <div class="chooseRows">
 <div class="rangeRow"><input type="text" id="pageRange" aria-label="按整理后的序号选页" placeholder="例 1, 3-5, 8" maxlength="1200">${action('range', '选页', '', 'lite small')}</div>
 <div class="actions">${action('all', '全选', '', 'text small')}${action('odd', '奇数', '', 'text small')}${action('even', '偶数', '', 'text small')}${action('invert', '反选', '', 'text small')}${action('none', '取消选择', '', 'text small')}</div>
 </div>
 <div class="editBar"><strong id="pickCount" aria-live="polite"></strong>
 ${action('earlier', '前移', 'left', 'plain')}${action('later', '后移', 'right', 'plain')}${action('turn', '旋转', 'rotate', 'plain')}${action('duplicate', '复制', 'copy', 'plain')}${action('blank', '加空白', 'blank', 'plain')}${action('only', '只留所选', '', 'plain')}${action('remove', '删除', 'trash', 'plain risk')}
 <details id="extraEdit"><summary>更多</summary><div class="menuList">${action('first', '移到最前', '', 'plain')}${action('last', '移到最后', '', 'plain')}${action('reverse', '反转顺序', '', 'plain')}${action('split', '逐页拆分 ZIP', '', 'plain')}</div></details>
 </div>
 <div id="pageBoard"></div>
 <div class="studioBottom"><small>点击选页，拖动换序。按住 Shift 可连续选择。</small>${action('clear', '清空工作区', '', 'text small')}</div>
 </div></div>
 <aside class="mintRail card"><h2>输出方式</h2><div id="modes">
 ${tile('original', [1], '保留原尺寸与方向')}
 ${tile('a4', ['A4'], '适合纸张尺寸不一的原稿')}
 ${tile('two', [1, 2], '横向 A4，左右并排')}
 ${tile('book', [8, 1], '双面印后对折，自动排页')}</div>
 <div id="adjustGap"><label>四周留白 <span><input type="number" id="edgeSpace" min="0" max="25" step="1" value="6"> mm</span></label></div>
 <label class="doubleLine"><input type="checkbox" id="duplexStudio" checked>按双面估算纸张</label>
 <div class="paperPlan" id="paperPlan" aria-live="polite"></div>
 <label id="nameField">文件名<input type="text" id="studioName" maxlength="75" placeholder="成品文件名"></label>
 <div class="outBtns">${action('preview', '预览', 'eye', 'lite')}${action('exportPDF', '导出 PDF', 'down', 'dark')}</div>
 <div class="tinyHelp" id="outputTip"></div></aside>
 </div></div>`;
  $('stopStudio').onclick = () => {
    Studio.stop = true;
  };
  $('addSource').onchange = (e) => addSources(e.target.files).catch((e) => say(msg(e), true));
  const stage = $('studioDrop');
  stage.ondragover = (e) => {
    e.preventDefault();
    if (!Studio.busy && e.dataTransfer.types.includes('Files')) stage.classList.add('over');
  };
  stage.ondragleave = (e) => {
    if (!stage.contains(e.relatedTarget)) stage.classList.remove('over');
  };
  stage.ondrop = async (e) => {
    e.preventDefault();
    stage.classList.remove('over');
    if (Studio.busy || !e.dataTransfer.types.includes('Files')) return;
    try {
      await addSources(await folderFiles(e.dataTransfer.items, true));
    } catch (e) {
      say(msg(e), true);
    }
  };
  $('studioInner').onclick = (e) => studioClick(e).catch((e) => say(msg(e), true));
  $('pageRange').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sel('#studio [data-op=range]').click();
    }
  };
  $('modes').onchange = (e) => {
    Studio.mode = e.target.value;
    disposeProof();
    summaryStudio();
  };
  $('duplexStudio').onchange = (e) => {
    Studio.duplex = e.target.checked;
    summaryStudio();
  };
  $('edgeSpace').onchange = (e) => {
    const q = e.target.valueAsNumber;
    if (!Number.isInteger(q) || q < 0 || q > 25) {
      e.target.value = Studio.margin;
      say('请使用 0 至 25 的整数。', true);
      return;
    }
    Studio.margin = q;
    disposeProof();
  };
  document.addEventListener('keydown', (e) => {
    if (
      activeTab !== 'studio' ||
      $('dialog').open ||
      Studio.busy ||
      !Studio.pages.length ||
      e.target.closest('input,select,textarea,[contenteditable]')
    )
      return;
    let cmd = '';
    if (e.ctrlKey || e.metaKey)
      cmd = { a: 'all', z: e.shiftKey ? 'redo' : 'undo', y: 'redo' }[e.key.toLowerCase()];
    else if (e.key === 'Delete') cmd = 'remove';
    else if (e.key === 'Escape') cmd = 'none';
    if (cmd) {
      e.preventDefault();
      sel('#studio [data-op=' + cmd + ']')?.click();
    }
  });
  paintBoard();
}
function summaryStudio() {
  const { pages, mode, duplex } = Studio,
    has = !!pages.length;
  const data = MintLayout.counts(pages, mode, duplex);
  const used = new Set(pages.filter((p) => !p.blank).map((p) => p.src)).size;
  $('studioSummary').textContent = has
    ? used + ' 个文件　·　' + pages.length + ' 页　·　' + modes[mode]
    : '选页、合并、旋转、拼印，一次排好。';
  $('welcome').hidden = has;
  $('board').hidden = !has;
  $('pagesActions').hidden = !has && !Studio.back.length && !Studio.ahead.length;
  $('freeSources').hidden = has || !Studio.docs.size;
  $('nameField').hidden = !has;
  $('adjustGap').hidden = mode === 'original';
  $('duplexStudio').checked = mode === 'book' || duplex;
  $('duplexStudio').disabled = mode === 'book';
  $('paperPlan').innerHTML = has
    ? `<span>成品 <b>${data.sides}</b> 面</span><span>约 <b>${data.sheets}</b> 张纸</span>`
    : '<span>加入文件后显示面数与用纸</span>';
  $('outputTip').textContent =
    (data.auto ? '已自动补 ' + data.auto + ' 个空白位。' : '') +
    {
      original: '合并导出全部页面。「只留所选」可提取部分页。',
      two: '成品已拼页。打印时选择每面 1 页。',
      a4: '等比例缩放并居中，纸张纵向。',
      book: '左侧装订，横向 A4 双面短边翻页，建议先试印一张。',
    }[mode];
  for (const btn of all('#studio [data-op]')) {
    const k = btn.dataset.op;
    if (k === 'undo') btn.disabled = !Studio.back.length;
    if (k === 'redo') btn.disabled = !Studio.ahead.length;
    if (['preview', 'exportPDF'].includes(k)) btn.disabled = !has;
  }
}
function markSelection() {
  for (const tile of all('[data-page-tile]'))
    tile.setAttribute('aria-pressed', Studio.pick.has(+tile.dataset.pageTile));
  $('pickCount').textContent = '选中 ' + Studio.pick.size + ' 页';
  for (const b of all('#studio .editBar [data-op]'))
    b.disabled = !Studio.pick.size && !['blank', 'reverse', 'split'].includes(b.dataset.op);
  const spl = sel('#studio [data-op=split]');
  spl.textContent = Studio.pick.size ? '拆分所选为 ZIP' : '拆分全部为 ZIP';
}
let dragRows = null,
  thumbnailQueue = Promise.resolve();
function paintBoard() {
  Studio.tiles?.disconnect();
  summaryStudio();
  const holder = $('pageBoard'),
    rev = Studio.revision;
  holder.replaceChildren();
  const used = [...Studio.docs.values()].filter((d) => Studio.pages.some((p) => p.src === d.id));
  $('fileChips').innerHTML = used
    .map(
      (d) =>
        `<button class="origin" data-accent="${d.accent}" data-source="${d.id}" title="选中此文件的全部页面"><b>${d.label}</b><span>${esc(d.name)}</span><small>${Studio.pages.filter((p) => p.src === d.id).length} 页</small></button>`,
    )
    .join('');
  if (!Studio.pages.length) return;
  const io = (Studio.tiles = new IntersectionObserver(
    (changes) => {
      for (const item of changes) {
        const btn = item.target;
        if (!item.isIntersecting) continue;
        io.unobserve(btn);
        const p = Studio.pages.find((p) => p.id === +btn.dataset.pageTile);
        if (!p || p.blank) continue;
        thumbnailQueue = thumbnailQueue.then(async () => {
          if (rev !== Studio.revision || !btn.isConnected) return;
          const d = Studio.docs.get(p.src),
            slot = sel('.leafBox', btn);
          let pg;
          try {
            pg = await d.doc.getPage(p.page);
            const v = pg.getViewport({ scale: 1, rotation: (pg.rotate + p.rotate) % 360 });
            const s = Math.min(192 / v.width, 246 / v.height);
            const vp = pg.getViewport({ scale: s, rotation: (pg.rotate + p.rotate) % 360 });
            const cv = document.createElement('canvas');
            cv.width = Math.ceil(vp.width);
            cv.height = Math.ceil(vp.height);
            await pg.render({
              canvas: cv,
              canvasContext: cv.getContext('2d', { alpha: false }),
              viewport: vp,
              background: 'white',
              intent: 'print',
              annotationMode: 2,
            }).promise;
            if (btn.isConnected) slot.replaceChildren(cv);
          } catch {
            if (btn.isConnected) slot.textContent = '预览不可用';
          } finally {
            pg?.cleanup();
          }
        });
      }
    },
    { rootMargin: '280px' },
  ));
  Studio.pages.forEach((p, i) => {
    const source = Studio.docs.get(p.src),
      t = document.createElement('button');
    t.type = 'button';
    t.className = 'pageTile';
    t.draggable = true;
    t.dataset.pageTile = p.id;
    t.dataset.accent = source?.accent ?? 'blank';
    t.setAttribute(
      'aria-label',
      '第 ' + (i + 1) + ' 页，' + (p.blank ? '空白页' : source.name + ' 原第 ' + p.page + ' 页'),
    );
    t.innerHTML = `<span class="leafBox">${p.blank ? '<span class="whitePage">空白</span>' : '…'}</span><span class="pickMark">${icon('tick')}</span><span class="pageID"><b>${i + 1}</b><small>${esc(inkLabel(p))}</small></span>`;
    t.ondragstart = (e) => {
      dragRows = Studio.pick.has(p.id) ? new Set(Studio.pick) : new Set([p.id]);
      e.dataTransfer.setData('text/plain', 'PaperMint · ' + dragRows.size);
      e.dataTransfer.effectAllowed = 'move';
      t.classList.add('dragging');
    };
    t.ondragover = (e) => {
      if (!dragRows || dragRows.has(p.id)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      const b = t.getBoundingClientRect();
      t.dataset.where = e.clientX > b.left + b.width / 2 ? 'after' : 'before';
    };
    t.ondragleave = (e) => {
      if (!t.contains(e.relatedTarget)) delete t.dataset.where;
    };
    t.ondrop = (e) => {
      if (!dragRows) return;
      e.preventDefault();
      e.stopPropagation();
      const at =
          t.dataset.where === 'after'
            ? Studio.pages.slice(i + 1).find((x) => !dragRows.has(x.id))?.id
            : p.id,
        group = dragRows;
      dragRows = null;
      delete t.dataset.where;
      moveSelection(group, at);
    };
    t.ondragend = () => {
      dragRows = null;
      t.classList.remove('dragging');
      all('[data-where]').forEach((u) => delete u.dataset.where);
    };
    holder.append(t);
    if (!p.blank) io.observe(t);
  });
  markSelection();
}
async function studioClick(e) {
  const b = e.target.closest('button');
  if (!b || Studio.busy) return;
  $('extraEdit').open = false;
  if (b.dataset.open) return selectTab(b.dataset.open);
  if (b.dataset.pageTile) return togglePage(+b.dataset.pageTile, e.shiftKey);
  if (b.dataset.source)
    return selectPages(Studio.pages.filter((p) => p.src === +b.dataset.source).map((p) => p.id));
  const ids = Studio.pages.map((p) => p.id),
    op = b.dataset.op;
  switch (op) {
    case 'add':
      $('addSource').value = '';
      $('addSource').click();
      break;
    case 'demo':
      return applyExample('studio');
    case 'undo':
      return travel(true);
    case 'redo':
      return travel(false);
    case 'clear':
      popup(
        '清空工作区？',
        '<p>本次选择和撤销记录将清空，原 PDF 不变。</p><div class="confirm"><button id="dropAll" class="dark">清空</button></div>',
      );
      $('dropAll').onclick = () => {
        emptyStudio();
        dismiss();
      };
      break;
    case 'none':
      return selectPages([]);
    case 'all':
      return selectPages(ids);
    case 'odd':
    case 'even':
      return selectPages(ids.filter((id, i) => i % 2 === (op === 'odd' ? 0 : 1)));
    case 'invert':
      return selectPages(ids.filter((id) => !Studio.pick.has(id)));
    case 'range':
      return selectPages(MintLayout.selection($('pageRange').value, ids.length).map((i) => ids[i]));
    case 'preview':
      return showProof();
    case 'exportPDF': {
      const result = await workOn('正在排版', makeProof);
      if (result) {
        if (result.fallback || Studio.mode === 'book') return showProof();
        downloadStudio(result);
      }
      break;
    }
    case 'split':
      return splitPages();
    default:
      editSelection(op);
  }
}
