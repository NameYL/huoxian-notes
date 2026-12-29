// Only loaded on demand. The original PDF link always remains available.
import {getDocument, GlobalWorkerOptions} from './pdfjs/pdf.min.js';

const asset = name => new URL('./pdfjs/' + name, import.meta.url).href;
GlobalWorkerOptions.workerSrc = asset('pdf.worker.min.js');

export function openReader(dialog, url, first) {
  const find = selector => dialog.querySelector(selector);
  const viewport = find('#reader-body');
  const canvas = find('canvas');
  const state = find('#reader-state');
  const page = find('#reader-page');
  const prev = find('#reader-prev');
  const next = find('#reader-next');
  const zoom = find('#reader-zoom');
  const form = find('form');
  const submit = find('[type=submit]');
  const original = find('#reader-original');
  const controls = [page, prev, next, zoom, submit];
  let pdf, rendering, loading, revision = 0, current = first, enlarged = false;

  function showError() {
    state.textContent = '第 ' + current + ' 页未能显示。请点上方「原 PDF」查看，或检查网络后重试。';
    canvas.hidden = true;
  }

  async function show(n) {
    if (!pdf || !Number.isInteger(n) || n < 1 || n > pdf.numPages) return;
    const id = ++revision;
    rendering?.cancel();
    current = n;
    page.value = n;
    prev.disabled = n === 1;
    next.disabled = n === pdf.numPages;
    original.href = url + '#page=' + n;
    state.textContent = '正在打开第 ' + n + ' 页…';
    canvas.hidden = true;
    try {
      const sheet = await pdf.getPage(n);
      if (id !== revision) return;
      const base = sheet.getViewport({scale: 1});
      // Render one page at a time and cap the backing store for mobile devices.
      const width = viewport.clientWidth * (enlarged ? 2 : 1);
      const scale = Math.min(width * Math.max(2, window.devicePixelRatio) / base.width,
        4096 / Math.max(base.width, base.height), Math.sqrt(6000000 / (base.width * base.height)));
      const box = sheet.getViewport({scale});
      canvas.width = Math.ceil(box.width);
      canvas.height = Math.ceil(box.height);
      canvas.style.width = enlarged ? '200%' : '100%';
      canvas.setAttribute('aria-label', '课件第 ' + n + ' 页');
      rendering = sheet.render({canvas, viewport: box});
      await rendering.promise;
      if (id !== revision) return;
      state.textContent = '';
      canvas.hidden = false;
      viewport.scrollTo(0, 0);
      sheet.cleanup();
    } catch (error) {
      if (id === revision && error.name !== 'RenderingCancelledException') showError();
    }
  }

  dialog.addEventListener('close', () => {
    revision++;
    rendering?.cancel();
    loading?.destroy().catch(() => {});
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
    zoom.textContent = '放大';
    controls.forEach(control => { control.disabled = true; });
    prev.onclick = next.onclick = zoom.onclick = form.onsubmit = null;
  }, {once: true});

  loading = getDocument({
    url, cMapUrl: asset('cmaps/'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts/'),
    wasmUrl: asset('wasm/'), iccUrl: asset('iccs/'),
    disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144
  });
  loading.promise.then(doc => {
    if (revision || !dialog.open) return;
    pdf = doc;
    page.max = doc.numPages;
    find('#reader-total').textContent = '/ ' + doc.numPages;
    controls.forEach(control => { control.disabled = false; });
    form.onsubmit = event => {
      event.preventDefault();
      page.blur();
      show(page.valueAsNumber);
    };
    prev.onclick = () => show(current - 1);
    next.onclick = () => show(current + 1);
    zoom.onclick = () => {
      enlarged = !enlarged;
      zoom.textContent = enlarged ? '适宽' : '放大';
      show(current);
    };
    show(first);
  }).catch(() => { if (!revision) showError(); });
}
