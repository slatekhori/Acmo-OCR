/**
 * AcmoOCR — High-Performance Bengali & English OCR Engine
 * Powered by Ollama AI Vision & Hybrid Local OCR
 */
(() => {
  'use strict';

  // Configure PDF.js worker
  const pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
  if (pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  // Application State
  const state = {
    engine: localStorage.getItem('acmo_ocr_engine') || 'easyocr', // 'easyocr' | 'ollama' | 'tesseract'
    mode: 'image', // 'image' | 'pdf'
    file: null,
    baseImageElement: null,
    docCanvas: null,
    rotation: 0, // 0, 90, 180, 270
    filter: 'none', // 'none' | 'contrast' | 'binarize'
    pdfDoc: null,
    pdfCurrentPage: 1,
    pdfTotalPages: 0,
    isProcessing: false,
    cancelRequested: false,
    abortController: null,
    fontSize: 16,
    cameraStream: null,
    // Text Selection & Verification State
    showHighlights: true,
    pageBoxes: {}, // map of pageNum -> Array of { normX, normY, normW, normH, text, confidence, source }
    inspectorScale: 1.0,
    inspectorPageNum: 1,
    // Ollama Specifics
    ollamaBaseUrl: localStorage.getItem('acmo_ollama_url') || 'http://localhost:11434',
    ollamaConnected: false,
    installedModels: [],
    selectedOllamaModel: localStorage.getItem('acmo_ollama_model') || ''
  };

  const STORAGE_KEY = 'acmo_ocr_history_v2';

  // Vision model heuristics (Local vision models)
  const VISION_MODEL_NAMES = [
    'llava',
    'llama3.2-vision',
    'minicpm-v',
    'qwen2.5-vl',
    'qwen2-vl',
    'bakllava',
    'moondream',
    'phi3-vision',
    'llava-phi3'
  ];

  // DOM Elements
  const els = {
    // Navigation
    sidebar: document.getElementById('sidebar'),
    mobileMenuToggle: document.getElementById('mobileMenuToggle'),
    navBtns: document.querySelectorAll('.nav-btn'),
    tabViews: document.querySelectorAll('.tab-view'),
    activeBreadcrumb: document.getElementById('activeBreadcrumb'),
    historyBadge: document.getElementById('historyBadge'),
    btnTrySample: document.getElementById('btnTrySample'),

    // Top status pill
    ollamaStatusPill: document.getElementById('ollamaStatusPill'),
    ollamaTopDot: document.getElementById('ollamaTopDot'),
    ollamaTopText: document.getElementById('ollamaTopText'),

    // Engine Selection
    engineEasyOcr: document.getElementById('engineEasyOcr'),
    engineOllama: document.getElementById('engineOllama'),
    engineTesseract: document.getElementById('engineTesseract'),
    easyocrConfigBox: document.getElementById('easyocrConfigBox'),
    ollamaConfigBox: document.getElementById('ollamaConfigBox'),
    tesseractConfigBox: document.getElementById('tesseractConfigBox'),
    easyOcrLanguageSelect: document.getElementById('easyOcrLanguageSelect'),
    easyOcrParagraphMode: document.getElementById('easyOcrParagraphMode'),
    easyOcrStatusTag: document.getElementById('easyOcrStatusTag'),
    ollamaModelSelect: document.getElementById('ollamaModelSelect'),
    btnRefreshOllamaModels: document.getElementById('btnRefreshOllamaModels'),
    refreshIcon: document.getElementById('refreshIcon'),
    noVisionNotice: document.getElementById('noVisionNotice'),
    ollamaPromptPreset: document.getElementById('ollamaPromptPreset'),

    // Input & Mode
    modeBtns: document.querySelectorAll('.mode-tab-btn'),
    btnModeCamera: document.getElementById('btnModeCamera'),
    fileInput: document.getElementById('fileInput'),
    dropZone: document.getElementById('dropZone'),
    dropzoneEmpty: document.getElementById('dropzoneEmpty'),
    dropzonePreview: document.getElementById('dropzonePreview'),
    formatNotice: document.getElementById('formatNotice'),
    imagePreview: document.getElementById('imagePreview'),
    docCanvas: document.getElementById('docCanvas'),
    fileTypeBadge: document.getElementById('fileTypeBadge'),
    previewFileName: document.getElementById('previewFileName'),
    previewFileSize: document.getElementById('previewFileSize'),
    btnChangeFile: document.getElementById('btnChangeFile'),
    btnRemoveFile: document.getElementById('btnRemoveFile'),

    // Preprocessing Toolbar
    enhancementToolbar: document.getElementById('enhancementToolbar'),
    btnRotateLeft: document.getElementById('btnRotateLeft'),
    btnRotateRight: document.getElementById('btnRotateRight'),
    btnFilterGrayscale: document.getElementById('btnFilterGrayscale'),
    btnFilterBinarize: document.getElementById('btnFilterBinarize'),
    btnResetFilters: document.getElementById('btnResetFilters'),

    // PDF Controls
    pdfNavBox: document.getElementById('pdfNavBox'),
    pdfTotalPagesLabel: document.getElementById('pdfTotalPagesLabel'),
    pdfCurrentPageDisplay: document.getElementById('pdfCurrentPageDisplay'),
    btnPdfPrevPage: document.getElementById('btnPdfPrevPage'),
    btnPdfNextPage: document.getElementById('btnPdfNextPage'),
    pdfRangeSelect: document.getElementById('pdfRangeSelect'),
    customRangeRow: document.getElementById('customRangeRow'),
    customRangeInput: document.getElementById('customRangeInput'),
    chkForceOcrAllPages: document.getElementById('chkForceOcrAllPages'),
    rangeHintBadge: document.getElementById('rangeHintBadge'),

    // Text Selection & Inspector Elements
    canvasRelWrapper: document.getElementById('canvasRelWrapper'),
    textHighlightOverlay: document.getElementById('textHighlightOverlay'),
    selectionTrackerBox: document.getElementById('selectionTrackerBox'),
    selectionStatusSubtext: document.getElementById('selectionStatusSubtext'),
    selectionCountPill: document.getElementById('selectionCountPill'),
    btnToggleHighlights: document.getElementById('btnToggleHighlights'),
    btnToggleHighlightText: document.getElementById('btnToggleHighlightText'),
    btnOpenPageInspector: document.getElementById('btnOpenPageInspector'),

    // Page Inspector Modal Elements
    pageInspectorModal: document.getElementById('pageInspectorModal'),
    inspectorModalTitle: document.getElementById('inspectorModalTitle'),
    inspectorSubtitle: document.getElementById('inspectorSubtitle'),
    inspectorCanvas: document.getElementById('inspectorCanvas'),
    inspectorBoxOverlay: document.getElementById('inspectorBoxOverlay'),
    inspectorCanvasWrapper: document.getElementById('inspectorCanvasWrapper'),
    inspectorViewport: document.getElementById('inspectorViewport'),
    inspectorZoomLevel: document.getElementById('inspectorZoomLevel'),
    btnInspectorZoomOut: document.getElementById('btnInspectorZoomOut'),
    btnInspectorZoomIn: document.getElementById('btnInspectorZoomIn'),
    btnInspectorZoomFit: document.getElementById('btnInspectorZoomFit'),
    btnModalToggleHighlights: document.getElementById('btnModalToggleHighlights'),
    modalToggleHlText: document.getElementById('modalToggleHlText'),
    btnCloseInspector: document.getElementById('btnCloseInspector'),
    drawerItemCount: document.getElementById('drawerItemCount'),
    coveragePercentLabel: document.getElementById('coveragePercentLabel'),
    coverageBarFill: document.getElementById('coverageBarFill'),
    inspectorSearchInput: document.getElementById('inspectorSearchInput'),
    inspectorTextList: document.getElementById('inspectorTextList'),
    btnInspectorCopyAll: document.getElementById('btnInspectorCopyAll'),
    textInspectTooltip: document.getElementById('textInspectTooltip'),

    // Settings & Actions
    languageSelect: document.getElementById('languageSelect'),
    tessAccuracyMode: document.getElementById('tessAccuracyMode'),
    tessPsmMode: document.getElementById('tessPsmMode'),
    chkAutoPreprocess: document.getElementById('chkAutoPreprocess'),
    chkAutoBengaliFix: document.getElementById('chkAutoBengaliFix'),
    convertBtn: document.getElementById('convertBtn'),
    progressContainer: document.getElementById('progressContainer'),
    progressStage: document.getElementById('progressStage'),
    progressPercentage: document.getElementById('progressPercentage'),
    progressBarFill: document.getElementById('progressBarFill'),
    progressDetail: document.getElementById('progressDetail'),
    btnCancelTask: document.getElementById('btnCancelTask'),

    // Output & Tools
    outputText: document.getElementById('outputText'),
    emptyEditorOverlay: document.getElementById('emptyEditorOverlay'),
    statusDot: document.getElementById('statusDot'),
    statusMessage: document.getElementById('statusMessage'),
    countWords: document.getElementById('countWords'),
    countChars: document.getElementById('countChars'),
    countLines: document.getElementById('countLines'),
    btnFontInc: document.getElementById('btnFontInc'),
    btnFontDec: document.getElementById('btnFontDec'),
    fontSizeLabel: document.getElementById('fontSizeLabel'),
    btnCleanBlankLines: document.getElementById('btnCleanBlankLines'),
    btnMergeLines: document.getElementById('btnMergeLines'),
    btnToggleFindReplace: document.getElementById('btnToggleFindReplace'),
    findReplacePanel: document.getElementById('findReplacePanel'),
    findInput: document.getElementById('findInput'),
    replaceInput: document.getElementById('replaceInput'),
    btnDoReplace: document.getElementById('btnDoReplace'),
    btnCloseFind: document.getElementById('btnCloseFind'),
    btnClearText: document.getElementById('btnClearText'),
    btnCopyText: document.getElementById('btnCopyText'),
    btnDownloadTxt: document.getElementById('btnDownloadTxt'),
    btnDownloadDoc: document.getElementById('btnDownloadDoc'),
    btnPrintText: document.getElementById('btnPrintText'),

    // History View
    historyListContainer: document.getElementById('historyListContainer'),
    emptyHistoryState: document.getElementById('emptyHistoryState'),
    historySearchInput: document.getElementById('historySearchInput'),
    btnClearAllHistory: document.getElementById('btnClearAllHistory'),
    btnGoBackToConverter: document.getElementById('btnGoBackToConverter'),

    // Ollama Settings View
    ollamaHostInput: document.getElementById('ollamaHostInput'),
    btnTestOllamaConn: document.getElementById('btnTestOllamaConn'),

    // Camera Modal
    cameraModal: document.getElementById('cameraModal'),
    cameraVideo: document.getElementById('cameraVideo'),
    btnCloseCamera: document.getElementById('btnCloseCamera'),
    btnCancelCamera: document.getElementById('btnCancelCamera'),
    btnCapturePhoto: document.getElementById('btnCapturePhoto'),

    // Toast
    appToast: document.getElementById('appToast')
  };

  state.docCanvas = els.docCanvas;

  // -------------------------------------------------------------
  // Utility & Notification Functions
  // -------------------------------------------------------------
  let toastTimer = null;
  function showToast(message, isError = false) {
    if (!els.appToast) return;
    els.appToast.textContent = message;
    els.appToast.style.backgroundColor = isError ? '#ef4444' : '#1e293b';
    els.appToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.appToast.classList.remove('show');
    }, 3200);
  }

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function toBengaliNumber(num) {
    const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return String(num).replace(/[0-9]/g, d => bengaliDigits[Number(d)]);
  }

  // -------------------------------------------------------------
  // Ollama API URL Helper (handles proxy or direct)
  // -------------------------------------------------------------
  function getOllamaApiEndpoint(path) {
    // If opened via our local server (port 5000) or proxy is available
    if (window.location.protocol.startsWith('http') && (window.location.port === '5000' || window.location.pathname.startsWith('/api/ollama'))) {
      return `/api/ollama${path}`;
    }
    // Direct connection to configured Ollama URL
    const base = (state.ollamaBaseUrl || 'http://localhost:11434').replace(/\/+$/, '');
    return `${base}${path}`;
  }

  // -------------------------------------------------------------
  // Check Ollama Connection & Fetch Installed Models
  // -------------------------------------------------------------
  async function checkOllamaConnection(notify = false) {
    els.ollamaTopDot.className = 'ollama-status-dot disconnected';
    els.ollamaTopText.textContent = 'কানেকশন চেক হচ্ছে...';
    if (els.refreshIcon) els.refreshIcon.style.animation = 'spin 0.8s linear infinite';

    try {
      const endpoint = getOllamaApiEndpoint('/api/tags');
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });

      if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
      const data = await res.json();
      const models = data.models || [];
      state.installedModels = models;
      state.ollamaConnected = true;

      // Update header pill
      els.ollamaTopDot.className = 'ollama-status-dot connected';
      els.ollamaTopText.textContent = `Ollama সক্রিয় (${toBengaliNumber(models.length)} মডেল)`;

      // Populate model dropdown
      populateOllamaModelsDropdown(models);

      if (notify) {
        showToast(`Ollama সফলভাবে সংযুক্ত! (${models.length} টি মডেল পাওয়া গেছে)`);
      }
    } catch (err) {
      console.warn('Ollama direct connection check failed:', err.message);
      state.ollamaConnected = false;
      els.ollamaTopDot.className = 'ollama-status-dot error';
      els.ollamaTopText.textContent = 'Ollama সংযোগ বিচ্ছিন্ন';

      els.ollamaModelSelect.innerHTML = `
        <option value="" disabled selected>⚠️ Ollama চালু নেই (ollama serve)</option>
      `;
      if (els.noVisionNotice) els.noVisionNotice.classList.remove('hidden');

      if (notify) {
        showToast('Ollama-র সাথে সংযোগ করা যায়নি। "ollama serve" চালু আছে কিনা দেখুন।', true);
      }
    } finally {
      if (els.refreshIcon) els.refreshIcon.style.animation = 'none';
    }
  }

  function populateOllamaModelsDropdown(models) {
    const select = els.ollamaModelSelect;
    select.innerHTML = '';

    if (!models || models.length === 0) {
      select.innerHTML = '<option value="" disabled selected>কোনো মডেল পাওয়া যায়নি</option>';
      els.noVisionNotice.classList.remove('hidden');
      return;
    }

    let hasVision = false;
    let selectedSet = false;

    // Check saved model
    const savedModel = state.selectedOllamaModel;

    models.forEach(m => {
      const name = m.name || m.model;
      const isCloud = name.includes(':cloud');
      const isVision =
        !isCloud &&
        ((m.details && m.details.families && m.details.families.includes('clip')) ||
          (m.capabilities && m.capabilities.includes('vision')) ||
          VISION_MODEL_NAMES.some(vn => name.toLowerCase().includes(vn)));

      if (isVision) hasVision = true;

      const opt = document.createElement('option');
      opt.value = name;
      if (isVision) {
        opt.textContent = `✨ ${name} (লোকাল Vision AI)`;
      } else if (isCloud) {
        opt.textContent = `☁️ ${name} (ক্লাউড মডেল - পেইড/ইন্টারনেট প্রয়োজন)`;
      } else {
        opt.textContent = `${name} (Non-Vision / শুধুমাত্র টেক্সট)`;
      }

      if (!selectedSet && (savedModel === name || (isVision && !savedModel))) {
        opt.selected = true;
        selectedSet = true;
        state.selectedOllamaModel = name;
      }

      select.appendChild(opt);
    });

    if (!selectedSet && models.length > 0) {
      select.options[0].selected = true;
      state.selectedOllamaModel = select.options[0].value;
    }

    els.noVisionNotice.classList.toggle('hidden', hasVision);
  }

  els.ollamaModelSelect.addEventListener('change', e => {
    state.selectedOllamaModel = e.target.value;
    localStorage.setItem('acmo_ollama_model', e.target.value);
  });

  els.btnRefreshOllamaModels.addEventListener('click', () => {
    checkOllamaConnection(true);
  });

  // Settings View: Test Ollama Connection
  if (els.btnTestOllamaConn) {
    els.btnTestOllamaConn.addEventListener('click', () => {
      const url = els.ollamaHostInput.value.trim();
      if (url) {
        state.ollamaBaseUrl = url;
        localStorage.setItem('acmo_ollama_url', url);
      }
      checkOllamaConnection(true);
    });
  }

  // -------------------------------------------------------------
  // Engine Switching (EasyOCR vs Ollama vs Tesseract)
  // -------------------------------------------------------------
  function setEngine(engine) {
    state.engine = engine;
    localStorage.setItem('acmo_ocr_engine', engine);

    const isEasyOcr = engine === 'easyocr';
    const isOllama = engine === 'ollama';
    const isTesseract = engine === 'tesseract';

    if (els.engineEasyOcr) els.engineEasyOcr.classList.toggle('active', isEasyOcr);
    if (els.engineOllama) els.engineOllama.classList.toggle('active', isOllama);
    if (els.engineTesseract) els.engineTesseract.classList.toggle('active', isTesseract);

    if (els.easyocrConfigBox) els.easyocrConfigBox.classList.toggle('hidden', !isEasyOcr);
    if (els.ollamaConfigBox) els.ollamaConfigBox.classList.toggle('hidden', !isOllama);
    if (els.tesseractConfigBox) els.tesseractConfigBox.classList.toggle('hidden', !isTesseract);

    if (isOllama && !state.ollamaConnected) {
      checkOllamaConnection();
    }
  }

  if (els.engineEasyOcr) els.engineEasyOcr.addEventListener('click', () => setEngine('easyocr'));
  if (els.engineOllama) els.engineOllama.addEventListener('click', () => setEngine('ollama'));
  if (els.engineTesseract) els.engineTesseract.addEventListener('click', () => setEngine('tesseract'));

  // -------------------------------------------------------------
  // Navigation & Tabs
  // -------------------------------------------------------------
  function switchTab(tabId) {
    els.navBtns.forEach(btn => {
      const match = btn.dataset.tab === tabId;
      btn.classList.toggle('active', match);
    });

    els.tabViews.forEach(view => {
      view.classList.toggle('active', view.id === `view${tabId.charAt(0).toUpperCase() + tabId.slice(1)}`);
    });

    const labels = {
      converter: 'কনভার্টার (Converter)',
      history: 'হিস্ট্রি (History)',
      ollamaSettings: 'Ollama AI সেটিংস (AI Settings)',
      help: 'সহায়িকা (Tips & Help)'
    };
    els.activeBreadcrumb.textContent = labels[tabId] || 'কনভার্টার';

    if (tabId === 'history') {
      renderHistoryList(els.historySearchInput ? els.historySearchInput.value : '');
    } else if (tabId === 'ollamaSettings') {
      if (els.ollamaHostInput) {
        els.ollamaHostInput.value = state.ollamaBaseUrl;
      }
    }

    if (window.innerWidth <= 768 && els.sidebar.classList.contains('mobile-open')) {
      els.sidebar.classList.remove('mobile-open');
    }
  }

  els.navBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  if (els.mobileMenuToggle) {
    els.mobileMenuToggle.addEventListener('click', () => {
      els.sidebar.classList.toggle('mobile-open');
    });
  }

  if (els.btnGoBackToConverter) {
    els.btnGoBackToConverter.addEventListener('click', () => switchTab('converter'));
  }

  // Copy code buttons in Vision notice
  document.querySelectorAll('.btn-copy-code').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const code = btn.dataset.code;
      if (code) {
        await navigator.clipboard.writeText(code);
        showToast(`কমান্ড কপি হয়েছে: ${code}`);
      }
    });
  });

  // -------------------------------------------------------------
  // Input Modes (Image / PDF / Camera)
  // -------------------------------------------------------------
  function setMode(mode) {
    if (state.isProcessing) return;
    state.mode = mode;

    els.modeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    if (mode === 'image') {
      els.fileInput.accept = 'image/png,image/jpeg,image/webp,image/bmp,image/tiff';
      els.formatNotice.textContent = 'JPG, PNG, WEBP, BMP';
      els.pdfNavBox.classList.add('hidden');
      els.pdfRangeGroup.classList.add('hidden');
    } else {
      els.fileInput.accept = 'application/pdf,.pdf';
      els.formatNotice.textContent = 'PDF ডকুমেন্ট (Max 50 MB)';
      els.pdfRangeGroup.classList.remove('hidden');
    }

    // Reset current file if wrong type
    if (state.file) {
      const isPdf = state.file.type === 'application/pdf' || state.file.name.toLowerCase().endsWith('.pdf');
      if ((mode === 'image' && isPdf) || (mode === 'pdf' && !isPdf)) {
        clearSelectedFile();
      }
    }
  }

  els.modeBtns.forEach(btn => {
    if (btn.dataset.mode) {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    }
  });

  // -------------------------------------------------------------
  // File Loading & Previews
  // -------------------------------------------------------------
  function clearSelectedFile() {
    state.file = null;
    state.baseImageElement = null;
    state.pdfDoc = null;
    state.pdfCurrentPage = 1;
    state.pdfTotalPages = 0;
    state.rotation = 0;
    state.filter = 'none';
    state.pageBoxes = {};

    els.fileInput.value = '';
    els.dropzonePreview.classList.add('hidden');
    els.dropzoneEmpty.classList.remove('hidden');
    els.enhancementToolbar.classList.add('hidden');
    els.pdfNavBox.classList.add('hidden');
    if (els.selectionTrackerBox) els.selectionTrackerBox.classList.add('hidden');
    if (els.textHighlightOverlay) {
      els.textHighlightOverlay.innerHTML = '';
      els.textHighlightOverlay.classList.add('hidden');
    }
    els.convertBtn.disabled = true;

    hideProgress();
    updateOutputStatus('ready', 'ফাইল দেওয়ার অপেক্ষায়...');
  }

  async function handleSelectedFile(file) {
    if (!file || state.isProcessing) return;

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (state.mode === 'image' && isPdf) {
      setMode('pdf');
    } else if (state.mode === 'pdf' && !isPdf) {
      setMode('image');
    }

    const limitMB = isPdf ? 50 : 25;
    if (file.size > limitMB * 1024 * 1024) {
      showToast(`ফাইলটি খুব বড়। সর্বোচ্চ সাইজ ${limitMB} MB।`, true);
      return;
    }

    state.file = file;
    state.rotation = 0;
    state.filter = 'none';

    // Show meta bar
    els.dropzoneEmpty.classList.add('hidden');
    els.dropzonePreview.classList.remove('hidden');
    els.previewFileName.textContent = file.name;
    els.previewFileSize.textContent = formatBytes(file.size);
    els.fileTypeBadge.textContent = isPdf ? 'PDF' : 'IMG';
    els.convertBtn.disabled = false;

    if (isPdf) {
      await loadPdfPreview(file);
    } else {
      await loadImagePreview(file);
    }

    showToast('ফাইল সফলভাবে লোড হয়েছে।');
    updateOutputStatus('ready', `${file.name} রূপান্তরের জন্য প্রস্তুত`);
  }

  // Load and Render Image Preview
  function loadImagePreview(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const img = new Image();
        img.onload = () => {
          state.baseImageElement = img;
          renderImageToCanvas();
          els.enhancementToolbar.classList.remove('hidden');
          els.pdfNavBox.classList.add('hidden');
          resolve();
        };
        img.onerror = () => {
          showToast('ছবি পড়তে সমস্যা হয়েছে। অন্য ছবি দিন।', true);
          reject();
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // Load and Render PDF Preview
  async function loadPdfPreview(file) {
    try {
      if (!pdfjsLib) {
        throw new Error('PDF লাইব্রেরি লোড হয়নি। ইন্টারনেট কানেকশন চেক করুন।');
      }
      const data = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      state.pdfDoc = pdf;
      state.pdfTotalPages = pdf.numPages;
      state.pdfCurrentPage = 1;

      els.pdfNavBox.classList.remove('hidden');
      els.enhancementToolbar.classList.remove('hidden');
      updatePdfNavDisplay();
      await renderPdfPageToCanvas(state.pdfCurrentPage);
    } catch (err) {
      console.error(err);
      showToast(err.message || 'পিডিএফ ফাইল ওপেন করা যায়নি।', true);
    }
  }

  async function renderPdfPageToCanvas(pageNum) {
    if (!state.pdfDoc) return;
    try {
      const page = await state.pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.6, rotation: state.rotation });
      const canvas = state.docCanvas;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.classList.remove('hidden');
      els.imagePreview.classList.add('hidden');

      await page.render({ canvasContext: ctx, viewport }).promise;

      if (state.filter !== 'none') {
        applyCanvasFilters();
      }

      // Automatically inspect and extract text layer boxes if not already cached
      if (!state.pageBoxes[pageNum]) {
        try {
          const nativeData = await extractNativePdfPageText(page, viewport);
          if (nativeData.boxes && nativeData.boxes.length > 0) {
            state.pageBoxes[pageNum] = nativeData.boxes;
          }
        } catch (te) {
          console.warn('Native text check error:', te);
        }
      }

      updateSelectionTrackerDisplay(pageNum);
    } catch (err) {
      console.error('PDF page render error:', err);
    }
  }

  function updatePdfNavDisplay() {
    els.pdfCurrentPageDisplay.textContent = toBengaliNumber(state.pdfCurrentPage);
    els.pdfTotalPagesLabel.textContent = `পৃষ্ঠা ${toBengaliNumber(state.pdfCurrentPage)} এর ${toBengaliNumber(state.pdfTotalPages)}`;
    els.btnPdfPrevPage.disabled = state.pdfCurrentPage <= 1;
    els.btnPdfNextPage.disabled = state.pdfCurrentPage >= state.pdfTotalPages;
    updatePdfRangeHint();
  }

  function updatePdfRangeHint() {
    if (!els.pdfRangeSelect || !els.rangeHintBadge) return;
    const val = els.pdfRangeSelect.value;
    const total = state.pdfTotalPages || 1;

    if (val === 'all') {
      els.rangeHintBadge.textContent = `সমস্ত ${toBengaliNumber(total)}টি পেজ কনভার্ট হবে`;
      if (els.customRangeRow) els.customRangeRow.classList.add('hidden');
    } else if (val === 'current') {
      els.rangeHintBadge.textContent = `শুধুমাত্র পেজ ${toBengaliNumber(state.pdfCurrentPage)} কনভার্ট হবে`;
      if (els.customRangeRow) els.customRangeRow.classList.add('hidden');
    } else if (val === 'first') {
      els.rangeHintBadge.textContent = `শুধুমাত্র ১ম পেজ কনভার্ট হবে`;
      if (els.customRangeRow) els.customRangeRow.classList.add('hidden');
    } else if (val === 'first3') {
      els.rangeHintBadge.textContent = `১ থেকে ${toBengaliNumber(Math.min(3, total))} নম্বর পেজ`;
      if (els.customRangeRow) els.customRangeRow.classList.add('hidden');
    } else if (val === 'first5') {
      els.rangeHintBadge.textContent = `১ থেকে ${toBengaliNumber(Math.min(5, total))} নম্বর পেজ`;
      if (els.customRangeRow) els.customRangeRow.classList.add('hidden');
    } else if (val === 'custom') {
      els.rangeHintBadge.textContent = `কাস্টম পেজ রেঞ্জ`;
      if (els.customRangeRow) els.customRangeRow.classList.remove('hidden');
    }
  }

  // -------------------------------------------------------------
  // Image & Canvas Preprocessing (Rotation & Filters)
  // -------------------------------------------------------------
  function renderImageToCanvas() {
    if (!state.baseImageElement) return;
    const img = state.baseImageElement;
    const canvas = state.docCanvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const rot = state.rotation % 360;
    if (rot === 90 || rot === 270) {
      canvas.width = img.height;
      canvas.height = img.width;
    } else {
      canvas.width = img.width;
      canvas.height = img.height;
    }

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (rot === 90) {
      ctx.translate(canvas.width, 0);
      ctx.rotate((90 * Math.PI) / 180);
    } else if (rot === 180) {
      ctx.translate(canvas.width, canvas.height);
      ctx.rotate((180 * Math.PI) / 180);
    } else if (rot === 270) {
      ctx.translate(0, canvas.height);
      ctx.rotate((270 * Math.PI) / 180);
    }

    ctx.drawImage(img, 0, 0);
    ctx.restore();

    canvas.classList.remove('hidden');
    els.imagePreview.classList.add('hidden');

    if (state.filter !== 'none') {
      applyCanvasFilters();
    }
  }

  function applyCanvasFilters() {
    const canvas = state.docCanvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const len = d.length;

    if (state.filter === 'contrast') {
      let min = 255;
      let max = 0;
      for (let i = 0; i < len; i += 4) {
        const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const range = max - min || 1;
      for (let i = 0; i < len; i += 4) {
        const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const normalized = Math.min(255, Math.max(0, ((v - min) / range) * 255));
        d[i] = normalized;
        d[i + 1] = normalized;
        d[i + 2] = normalized;
      }
    } else if (state.filter === 'binarize') {
      let sum = 0;
      for (let i = 0; i < len; i += 4) {
        sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      }
      const threshold = (sum / (len / 4)) * 0.92;
      for (let i = 0; i < len; i += 4) {
        const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const val = v < threshold ? 0 : 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  // Preprocessing Toolbar Handlers
  els.btnRotateLeft.addEventListener('click', async () => {
    state.rotation = (state.rotation + 270) % 360;
    if (state.mode === 'pdf') await renderPdfPageToCanvas(state.pdfCurrentPage);
    else renderImageToCanvas();
  });

  els.btnRotateRight.addEventListener('click', async () => {
    state.rotation = (state.rotation + 90) % 360;
    if (state.mode === 'pdf') await renderPdfPageToCanvas(state.pdfCurrentPage);
    else renderImageToCanvas();
  });

  els.btnFilterGrayscale.addEventListener('click', async () => {
    state.filter = 'contrast';
    if (state.mode === 'pdf') await renderPdfPageToCanvas(state.pdfCurrentPage);
    else renderImageToCanvas();
    showToast('অটো-কন্ট্রাস্ট ফিল্টার প্রয়োগ করা হয়েছে।');
  });

  els.btnFilterBinarize.addEventListener('click', async () => {
    state.filter = 'binarize';
    if (state.mode === 'pdf') await renderPdfPageToCanvas(state.pdfCurrentPage);
    else renderImageToCanvas();
    showToast('কালো-সাদা স্পষ্টকরণ ফিল্টার প্রয়োগ করা হয়েছে।');
  });

  els.btnResetFilters.addEventListener('click', async () => {
    state.rotation = 0;
    state.filter = 'none';
    if (state.mode === 'pdf') await renderPdfPageToCanvas(state.pdfCurrentPage);
    else renderImageToCanvas();
    showToast('ফিল্টার ও রোটেশন রিসেট হয়েছে।');
  });

  // PDF Page Navigation Buttons
  els.btnPdfPrevPage.addEventListener('click', async () => {
    if (state.pdfCurrentPage > 1) {
      state.pdfCurrentPage--;
      updatePdfNavDisplay();
      await renderPdfPageToCanvas(state.pdfCurrentPage);
    }
  });

  els.btnPdfNextPage.addEventListener('click', async () => {
    if (state.pdfCurrentPage < state.pdfTotalPages) {
      state.pdfCurrentPage++;
      updatePdfNavDisplay();
      await renderPdfPageToCanvas(state.pdfCurrentPage);
    }
  });

  // File Removal & Picker Buttons
  els.btnRemoveFile.addEventListener('click', e => {
    e.stopPropagation();
    clearSelectedFile();
  });

  els.btnChangeFile.addEventListener('click', e => {
    e.stopPropagation();
    els.fileInput.click();
  });

  els.dropZone.addEventListener('click', () => {
    if (!state.file) els.fileInput.click();
  });

  els.dropZone.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && !state.file) {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  els.fileInput.addEventListener('change', e => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  });

  // Drag & Drop
  ['dragenter', 'dragover'].forEach(name => {
    els.dropZone.addEventListener(name, e => {
      e.preventDefault();
      e.stopPropagation();
      els.dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(name => {
    els.dropZone.addEventListener(name, e => {
      e.preventDefault();
      e.stopPropagation();
      els.dropZone.classList.remove('dragover');
    });
  });

  els.dropZone.addEventListener('drop', e => {
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleSelectedFile(files[0]);
    }
  });

  // Clipboard Paste Support (Ctrl + V)
  window.addEventListener('paste', e => {
    if (state.isProcessing) return;
    const items = (e.clipboardData || e.originalEvent?.clipboardData)?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          const namedFile = new File([file], `Pasted-Image-${Date.now()}.png`, { type: file.type });
          setMode('image');
          handleSelectedFile(namedFile);
          showToast('ক্লিপবোর্ড থেকে ছবি পেস্ট করা হয়েছে!');
          break;
        }
      }
    }
  });

  // -------------------------------------------------------------
  // Webcam & Camera Integration
  // -------------------------------------------------------------
  els.btnModeCamera.addEventListener('click', async () => {
    if (state.isProcessing) return;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showToast('আপনার ব্রাউজারে ক্যামেরা সুবিধা পাওয়া যায়নি।', true);
        return;
      }
      state.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      els.cameraVideo.srcObject = state.cameraStream;
      els.cameraModal.classList.remove('hidden');
    } catch (err) {
      console.error(err);
      showToast('ক্যামেরা চালু করা সম্ভব হয়নি। পারমিশন চেক করুন।', true);
    }
  });

  function closeCameraModal() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach(track => track.stop());
      state.cameraStream = null;
    }
    els.cameraModal.classList.add('hidden');
  }

  els.btnCloseCamera.addEventListener('click', closeCameraModal);
  els.btnCancelCamera.addEventListener('click', closeCameraModal);

  els.btnCapturePhoto.addEventListener('click', () => {
    if (!state.cameraStream) return;
    const video = els.cameraVideo;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(blob => {
      const capturedFile = new File([blob], `Camera-Capture-${Date.now()}.jpg`, { type: 'image/jpeg' });
      closeCameraModal();
      setMode('image');
      handleSelectedFile(capturedFile);
      showToast('ক্যামেরা থেকে ছবি নেওয়া সম্পন্ন হয়েছে!');
    }, 'image/jpeg', 0.95);
  });

  // -------------------------------------------------------------
  // Sample Image Generator (Quick Demo Test)
  // -------------------------------------------------------------
  els.btnTrySample.addEventListener('click', () => {
    if (state.isProcessing) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 620;
    const ctx = canvas.getContext('2d');

    // Draw document background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header bar
    ctx.fillStyle = '#4f46e5';
    ctx.fillRect(40, 40, canvas.width - 80, 75);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    ctx.fillText('AcmoOCR — Ollama AI ভিশন ডেমো টেস্ট', 60, 88);

    // Document body text
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    ctx.fillText('বাংলা ও ইংরেজি OCR প্যারাগ্রাফ:', 60, 165);

    ctx.font = '19px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
    const lines = [
      '১. আমার সোনার বাংলা, আমি তোমায় ভালোবাসি। চিরদিন তোমার আকাশ, তোমার বাতাস।',
      '২. শিক্ষা জাতির মেরুদণ্ড। আধুনিক প্রযুক্তি ও AI মানুষের কাজকে সহজ ও দ্রুত করেছে।',
      '৩. AcmoOCR performs high-precision OCR using local Ollama Vision models.',
      '৪. Optical Character Recognition (OCR) converts images into digital editable text.',
      '৫. সাইবার ক্যাফে ও অফিশিয়াল কাজ নির্ভুল করতে এটি অত্যন্ত সহায়ক ও কার্যকর।'
    ];

    let y = 215;
    lines.forEach(line => {
      ctx.fillText(line, 60, y);
      y += 45;
    });

    // Watermark border
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 40, canvas.width - 80, canvas.height - 80);

    canvas.toBlob(blob => {
      const sampleFile = new File([blob], 'AcmoOCR-Sample-Demo.png', { type: 'image/png' });
      setMode('image');
      handleSelectedFile(sampleFile);
      showToast('ডেমো ছবি সফলভাবে লোড হয়েছে! এবার কনভার্ট করুন।');
    }, 'image/png');
  });

  // -------------------------------------------------------------
  // Progress Bar & Status
  // -------------------------------------------------------------
  function showProgress(percent, stage, detail) {
    els.progressContainer.classList.remove('hidden');
    els.progressBarFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    els.progressPercentage.textContent = `${Math.round(percent)}%`;
    els.progressStage.textContent = stage || 'প্রসেসিং চলছে...';
    els.progressDetail.textContent = detail || 'অনুগ্রহ করে কয়েক সেকেন্ড অপেক্ষা করুন...';
  }

  function hideProgress() {
    els.progressContainer.classList.add('hidden');
    els.progressBarFill.style.width = '0%';
  }

  function updateOutputStatus(type, message) {
    els.statusDot.className = `status-badge-dot ${type}`;
    els.statusMessage.textContent = message;
  }

  // -------------------------------------------------------------
  // Text Statistics & Cleanups
  // -------------------------------------------------------------
  function updateTextStats() {
    const text = els.outputText.value;
    const trimmed = text.trim();

    if (!trimmed) {
      els.countWords.textContent = '০ শব্দ';
      els.countChars.textContent = '০ অক্ষর';
      els.countLines.textContent = '০ লাইন';
      els.emptyEditorOverlay.classList.remove('hidden');
      return;
    }

    els.emptyEditorOverlay.classList.add('hidden');
    const words = trimmed.split(/\s+/u).filter(Boolean).length;
    const chars = text.length;
    const lines = text.split('\n').length;

    els.countWords.textContent = `${toBengaliNumber(words)} শব্দ`;
    els.countChars.textContent = `${toBengaliNumber(chars)} অক্ষর`;
    els.countLines.textContent = `${toBengaliNumber(lines)} লাইন`;
  }

  els.outputText.addEventListener('input', updateTextStats);

  // Font Size Controls for Bengali Readability
  els.btnFontInc.addEventListener('click', () => {
    if (state.fontSize < 30) {
      state.fontSize += 2;
      els.outputText.style.fontSize = `${state.fontSize}px`;
      els.fontSizeLabel.textContent = `${state.fontSize}px`;
    }
  });

  els.btnFontDec.addEventListener('click', () => {
    if (state.fontSize > 12) {
      state.fontSize -= 2;
      els.outputText.style.fontSize = `${state.fontSize}px`;
      els.fontSizeLabel.textContent = `${state.fontSize}px`;
    }
  });

  // Clean Blank Lines
  els.btnCleanBlankLines.addEventListener('click', () => {
    const raw = els.outputText.value;
    if (!raw.trim()) return;
    const cleaned = raw
      .split('\n')
      .map(l => l.trimEnd())
      .filter(l => l.trim().length > 0)
      .join('\n');
    els.outputText.value = cleaned;
    updateTextStats();
    showToast('অতিরিক্ত ফাঁকা লাইন মুছে ফেলা হয়েছে!');
  });

  // Merge Fragmented Lines
  els.btnMergeLines.addEventListener('click', () => {
    const raw = els.outputText.value;
    if (!raw.trim()) return;
    const merged = raw
      .replace(/\r\n/g, '\n')
      .replace(/([^\n।?!.])\n([^\n])/g, '$1 $2')
      .replace(/[ \t]+/g, ' ');
    els.outputText.value = merged;
    updateTextStats();
    showToast('ভেঙে যাওয়া লাইনগুলো জোড়া লাগানো হয়েছে!');
  });

  // Find & Replace
  els.btnToggleFindReplace.addEventListener('click', () => {
    els.findReplacePanel.classList.toggle('hidden');
    if (!els.findReplacePanel.classList.contains('hidden')) {
      els.findInput.focus();
    }
  });

  els.btnCloseFind.addEventListener('click', () => {
    els.findReplacePanel.classList.add('hidden');
  });

  els.btnDoReplace.addEventListener('click', () => {
    const findStr = els.findInput.value;
    const replaceStr = els.replaceInput.value;
    if (!findStr) return;
    const current = els.outputText.value;
    const count = current.split(findStr).length - 1;
    if (count === 0) {
      showToast('উক্ত শব্দটি খুঁজে পাওয়া যায়নি।', true);
      return;
    }
    els.outputText.value = current.split(findStr).join(replaceStr);
    updateTextStats();
    showToast(`${toBengaliNumber(count)} টি জায়গায় প্রতিস্থাপন সম্পন্ন হয়েছে!`);
  });

  // Clear Output
  els.btnClearText.addEventListener('click', () => {
    if (!els.outputText.value.trim()) return;
    if (confirm('আপনি কি নিশ্চিত যে সম্পূর্ণ টেক্সট মুছে ফেলতে চান?')) {
      els.outputText.value = '';
      updateTextStats();
      showToast('টেক্সট ক্লিয়ার করা হয়েছে।');
    }
  });

  // Copy Output
  els.btnCopyText.addEventListener('click', async () => {
    const text = els.outputText.value;
    if (!text.trim()) {
      showToast('কপি করার মতো কোনো টেক্সট নেই।', true);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('টেক্সট ক্লিপবোর্ডে কপি হয়েছে!');
    } catch {
      els.outputText.select();
      document.execCommand('copy');
      showToast('টেক্সট কপি হয়েছে!');
    }
  });

  // Download TXT (UTF-8 with BOM for Bengali preservation)
  els.btnDownloadTxt.addEventListener('click', () => {
    const text = els.outputText.value;
    if (!text.trim()) {
      showToast('ডাউনলোড করার মতো কোনো লেখা নেই।', true);
      return;
    }
    const blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const base = (state.file?.name || 'AcmoOCR-Text').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = `${base}-AcmoOCR.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('TXT ফাইল ডাউনলোড শুরু হয়েছে।');
  });

  // Download Word (.doc) formatted for Microsoft Word
  els.btnDownloadDoc.addEventListener('click', () => {
    const text = els.outputText.value;
    if (!text.trim()) {
      showToast('ডাউনলোড করার মতো কোনো লেখা নেই।', true);
      return;
    }
    const escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>AcmoOCR Export</title>
        <style>
          body {
            font-family: 'Hind Siliguri', 'Noto Sans Bengali', Arial, sans-serif;
            font-size: 14pt;
            line-height: 1.8;
          }
        </style>
      </head>
      <body>
        <div style="margin: 30px;">
          ${escaped}
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const base = (state.file?.name || 'AcmoOCR-Doc').replace(/\.[^.]+$/, '');
    a.href = url;
    a.download = `${base}-AcmoOCR.doc`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Word ফাইল (.doc) ডাউনলোড শুরু হয়েছে।');
  });

  // Print Output
  els.btnPrintText.addEventListener('click', () => {
    const text = els.outputText.value;
    if (!text.trim()) {
      showToast('প্রিন্ট করার জন্য কোনো টেক্সট নেই।', true);
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('পপ-আপ ব্লকার প্রিন্ট উইন্ডো খুলতে দেয়নি।', true);
      return;
    }
    const escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>AcmoOCR — Print</title>
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600&display=swap" rel="stylesheet">
        <style>
          body {
            font-family: 'Hind Siliguri', 'Noto Sans Bengali', sans-serif;
            font-size: 14pt;
            line-height: 1.8;
            padding: 40px;
            color: #111;
          }
        </style>
      </head>
      <body>
        <div>${escaped}</div>
        <script>
          window.onload = function() {
            window.print();
            window.close();
          };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  });

  // -------------------------------------------------------------
  // History Management (Local Storage)
  // -------------------------------------------------------------
  function getHistory() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveToHistory(file, text) {
    if (!text.trim()) return;
    const history = getHistory();
    const entry = {
      id: Date.now().toString(),
      name: file.name,
      type: state.mode,
      engine: state.engine,
      size: formatBytes(file.size),
      date: new Date().toLocaleString('bn-BD', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }),
      text: text.slice(0, 80000)
    };
    history.unshift(entry);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 40)));
    } catch {
      showToast('ব্রাউজারের মেমোরি পূর্ণ। পুরোনো হিস্ট্রি ডিলিট করুন।', true);
    }
    updateHistoryBadge();
  }

  function updateHistoryBadge() {
    const list = getHistory();
    if (els.historyBadge) {
      els.historyBadge.textContent = toBengaliNumber(list.length);
    }
  }

  function renderHistoryList(query = '') {
    const items = getHistory();
    const filtered = query.trim()
      ? items.filter(
          item =>
            item.name.toLowerCase().includes(query.toLowerCase()) ||
            item.text.toLowerCase().includes(query.toLowerCase())
        )
      : items;

    els.historyListContainer.innerHTML = '';
    const hasItems = filtered.length > 0;
    els.emptyHistoryState.classList.toggle('hidden', hasItems);

    filtered.forEach(item => {
      const card = document.createElement('div');
      card.className = 'history-item-card';

      const words = item.text.trim().split(/\s+/u).filter(Boolean).length;
      const snippet = item.text.trim().replace(/\s+/g, ' ').slice(0, 110) + '...';
      const engineBadge =
        item.engine === 'easyocr'
          ? '🔥 EasyOCR'
          : item.engine === 'ollama'
          ? '🦙 Ollama'
          : '⚡ Tesseract';

      card.innerHTML = `
        <div class="history-file-icon ${item.type === 'pdf' ? 'pdf' : ''}">
          ${item.type === 'pdf' ? 'PDF' : 'IMG'}
        </div>
        <div class="history-item-details">
          <h4>${item.name}</h4>
          <div class="history-item-meta">
            <span>📅 ${item.date}</span>
            <span>•</span>
            <span>💾 ${item.size}</span>
            <span>•</span>
            <span>⚙️ ${engineBadge}</span>
            <span>•</span>
            <span>📝 ${toBengaliNumber(words)} শব্দ</span>
          </div>
          <div class="history-preview-snippet">${snippet}</div>
        </div>
        <div class="history-item-actions">
          <button type="button" class="btn-history-load" data-id="${item.id}">এডিটরে ওপেন ➔</button>
          <button type="button" class="btn-history-del" data-id="${item.id}" title="মুছে ফেলুন">🗑️</button>
        </div>
      `;

      card.querySelector('.btn-history-load').addEventListener('click', () => {
        els.outputText.value = item.text;
        updateTextStats();
        switchTab('converter');
        updateOutputStatus('ready', `হিস্ট্রি থেকে ওপেনকৃত: ${item.name}`);
        showToast('হিস্ট্রি থেকে লেখা এডিটরে আনা হয়েছে!');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      card.querySelector('.btn-history-del').addEventListener('click', () => {
        deleteHistoryItem(item.id);
      });

      els.historyListContainer.appendChild(card);
    });
  }

  function deleteHistoryItem(id) {
    const items = getHistory().filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    renderHistoryList(els.historySearchInput ? els.historySearchInput.value : '');
    updateHistoryBadge();
    showToast('আইটেমটি হিস্ট্রি থেকে মুছে ফেলা হয়েছে।');
  }

  if (els.btnClearAllHistory) {
    els.btnClearAllHistory.addEventListener('click', () => {
      if (!getHistory().length) return;
      if (confirm('আপনি কি সমস্ত সেভ করা হিস্ট্রি মুছে ফেলতে চান?')) {
        localStorage.removeItem(STORAGE_KEY);
        renderHistoryList();
        updateHistoryBadge();
        showToast('সমস্ত হিস্ট্রি মুছে ফেলা হয়েছে!');
      }
    });
  }

  if (els.historySearchInput) {
    els.historySearchInput.addEventListener('input', e => {
      renderHistoryList(e.target.value);
    });
  }

  // -------------------------------------------------------------
  // Ollama AI Vision OCR Engine (with Realtime Streaming)
  // -------------------------------------------------------------
  function getOllamaPrompt(preset) {
    switch (preset) {
      case 'layout':
        return 'Perform Optical Character Recognition (OCR) on this document image. Transcribe all text verbatim, preserving exact paragraphs, headers, bullet points, and spatial formatting. Accurately transcribe both Bengali (বাংলা) and English text. Return only the extracted text without introductory or concluding conversational chat.';
      case 'table':
        return 'Extract all tabular data, tables, invoices, or structured records in this document into clean, formatted Markdown tables. Transcribe all numbers, Bengali (বাংলা) column names, and English text accurately. Return only the Markdown tables and text without conversational filler.';
      case 'handwritten':
        return 'Carefully read and transcribe the handwritten text, notes, slips, or receipts in this image. Decode Bengali (বাংলা) and English handwriting accurately using surrounding context. Output only the verbatim transcription without commentary.';
      case 'verbatim':
      default:
        return 'Perform OCR on this image. Extract and transcribe every word, letter, and number accurately. Preserve Bengali (বাংলা) script and English text exactly as written. Return only the extracted text without any conversational preamble or markdown code fences.';
    }
  }

  async function recognizeWithOllama(canvas, onChunk) {
    const model = state.selectedOllamaModel || els.ollamaModelSelect.value;
    if (!model) {
      throw new Error('অনুগ্রহ করে Ollama ভিশন মডেল নির্বাচন করুন (যেমন llava বা llama3.2-vision)।');
    }

    // Convert canvas to base64 JPEG without data URL prefix
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64Image = dataUrl.split(',')[1];

    const preset = els.ollamaPromptPreset.value;
    const prompt = getOllamaPrompt(preset);

    state.abortController = new AbortController();

    const endpoint = getOllamaApiEndpoint('/api/generate');
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model,
        prompt: prompt,
        images: [base64Image],
        stream: true,
        options: {
          temperature: 0.1
        }
      }),
      signal: state.abortController.signal
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = `Ollama API Error (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error) errMsg = parsed.error;
      } catch {}

      if (res.status === 402 || errMsg.includes('not included in your free usage') || errMsg.includes('Payment Required')) {
        throw new Error(
          `মডেল "${model}" একটি Ollama ক্লাউড মডেল, যার জন্য পেইড ক্রেডিট প্রয়োজন (402 Payment Required)। সম্পূর্ণ বিনামূল্যে ও অফলাইনে OCR করতে উপরে 'Tesseract.js' ইঞ্জিন বেছে নিন, অথবা টার্মিনালে 'ollama run llava' বা 'ollama run llava-phi3' ডাউনলোড করে লোকাল মডেল ব্যবহার করুন।`
        );
      }
      if (res.status === 502 || errMsg.includes('lookup ollama.com') || errMsg.includes('no such host')) {
        throw new Error(
          `Ollama ক্লাউড সার্ভারের সাথে সংযোগ বিচ্ছিন্ন (502 Bad Gateway)। ইন্টারনেট সংযোগ নেই অথবা ollama.com পৌঁছানো যাচ্ছে না। অফলাইনে ব্যবহারের জন্য উপরে 'Tesseract.js' সিলেক্ট করুন অথবা লোকাল Vision মডেল ব্যবহার করুন।`
        );
      }
      throw new Error(errMsg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep unfinished line

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          if (json.response) {
            fullText += json.response;
            if (onChunk) onChunk(json.response, fullText);
          }
        } catch (e) {
          // line might be partial
        }
      }
    }

    return fullText;
  }

  // -------------------------------------------------------------
  // Smart Canvas Preprocessor for High-Accuracy OCR
  // -------------------------------------------------------------
  function prepareCanvasForOcr(sourceCanvas) {
    if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) {
      return sourceCanvas;
    }

    // 1. Resolution & DPI enhancement:
    // Tesseract requires character glyphs to be at least 30-35px tall.
    // If image is small (e.g. mobile photo or low-res scan), upscale it cleanly.
    const maxDim = Math.max(sourceCanvas.width, sourceCanvas.height);
    let scale = 1.0;
    if (maxDim < 1100) {
      scale = 2.0;
    } else if (maxDim < 1700) {
      scale = 1.4;
    } else if (maxDim > 3600) {
      scale = 3200 / maxDim; // prevent browser memory overflow
    }

    const targetCanvas = document.createElement('canvas');
    targetCanvas.width = Math.round(sourceCanvas.width * scale);
    targetCanvas.height = Math.round(sourceCanvas.height * scale);
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, targetCanvas.width, targetCanvas.height);

    try {
      const imgData = ctx.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
      const data = imgData.data;
      const totalPixels = targetCanvas.width * targetCanvas.height;
      const hist = new Uint32Array(256);

      // Pass 1: compute grayscale luminance & build histogram
      for (let i = 0; i < data.length; i += 4) {
        const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
        data[i] = lum;
        hist[lum]++;
      }

      // Pass 2: find 1st and 99th percentiles to eliminate camera noise & shadow bias
      let count = 0;
      let minLum = 0;
      const p1Cutoff = Math.floor(totalPixels * 0.015);
      for (let i = 0; i < 256; i++) {
        count += hist[i];
        if (count >= p1Cutoff) {
          minLum = i;
          break;
        }
      }

      count = 0;
      let maxLum = 255;
      const p99Cutoff = Math.floor(totalPixels * 0.015);
      for (let i = 255; i >= 0; i--) {
        count += hist[i];
        if (count >= p99Cutoff) {
          maxLum = i;
          break;
        }
      }

      const range = maxLum - minLum || 1;

      // Pass 3: stretch contrast and snap clean whites & deep blacks
      for (let i = 0; i < data.length; i += 4) {
        const g = data[i];
        let stretched = ((g - minLum) * 255) / range;
        if (stretched < 0) stretched = 0;
        if (stretched > 255) stretched = 255;

        // Smart background whitening & ink darkening
        if (stretched > 218) {
          stretched = 255;
        } else if (stretched < 50) {
          stretched = 0;
        }

        data[i] = stretched;
        data[i + 1] = stretched;
        data[i + 2] = stretched;
      }

      ctx.putImageData(imgData, 0, 0);
    } catch (e) {
      console.warn('Preprocessing canvas warning:', e);
    }

    return targetCanvas;
  }

  // -------------------------------------------------------------
  // Bengali OCR Text Correction & Formatting
  // -------------------------------------------------------------
  function cleanBengaliOcrText(text) {
    if (!text || typeof text !== 'string') return '';

    let s = text;

    // 1. Dari (।) corrections:
    // Tesseract often outputs '|', '!', or '/' instead of Bengali Dari (।)
    s = s.replace(/([অ-হড়-য়া-ৌ্০-৯])\s*\|\s*/gu, '$1। ');
    s = s.replace(/([অ-হড়-য়া-ৌ্০-৯])\s*!(?=\s|$|\n)/gu, '$1। ');
    s = s.replace(/([অ-হড়-য়া-ৌ্০-৯])\s*\/(\s|$|\n)/gu, '$1।$2');

    // 2. Re-attach detached vowel signs (Kar):
    // Sometimes OCR separates consonant and vowel with a space, e.g. "ব া ং ল া" -> "বাংলা"
    s = s.replace(/([অ-হড়-য়])\s+([ািীুূৃেৈোৌ])/gu, '$1$2');
    s = s.replace(/([অ-হড়-য়])\s+([ািীুূৃেৈোৌ])/gu, '$1$2');

    // 3. Re-attach detached halant / hasanta (্) in compound characters (juktakhors):
    // e.g. "ক ্ ত" -> "ক্ত", "ন ্ দ" -> "ন্দ"
    s = s.replace(/([অ-হড়-য়])\s*্\s*([অ-হড়-য়])/gu, '$1্$2');
    s = s.replace(/([অ-হড়-য়]্)\s+([অ-হড়-য়])/gu, '$1$2');

    // 4. Re-attach detached diacritics: Chandrabindu (ঁ), Anusvara (ং), Visarga (ঃ)
    s = s.replace(/([অ-হড়-য়া-ৌ্])\s+([ঁংঃ])/gu, '$1$2');

    // 5. Fix Khanda-ta (ৎ):
    s = s.replace(/([অ-হড়-য়া-ৌ])\s*(\?['’]|ৎ\b)/gu, '$1ৎ');

    // 6. Fix zero (০) in Bengali numbers (misread as 'o', 'O', or '0'):
    s = s.replace(/([০-৯])[oO0](?=[০-৯])/gu, '$1০');
    s = s.replace(/([০-৯])[oO0](?=\s|[।,\-\/])/gu, '$1০');
    s = s.replace(/(^|\s|[।,\-\/])[oO0](?=[০-৯])/gu, '$1০');

    // 7. Remove single stray English letters inside pure Bengali text:
    s = s.replace(/([অ-হড়-য়া-ৌ্])\s+[lI1]\s+([অ-হড়-য়া-ৌ্])/gu, '$1 $2');

    // 8. Spacing normalization:
    s = s.replace(/[ \t]+/g, ' ');
    s = s.replace(/\s+([।!?])/gu, '$1');

    return s.trim();
  }

  // -------------------------------------------------------------
  // EasyOCR Engine (Python Deep Learning Backend)
  // -------------------------------------------------------------
  async function recognizeCanvasWithEasyOCR(canvas, lang = 'bn+en', paragraph = true) {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

    const res = await fetch('/api/easyocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: dataUrl,
        lang: lang,
        paragraph: paragraph
      }),
      signal: state.abortController ? state.abortController.signal : null
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = `EasyOCR সার্ভার এরর (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error) errMsg = parsed.error;
      } catch {}
      throw new Error(errMsg);
    }

    const data = await res.json();
    if (!data.success && data.error) {
      throw new Error(`EasyOCR ব্যর্থ হয়েছে: ${data.error}`);
    }

    const imgW = data.imageWidth || canvas.width || 1;
    const imgH = data.imageHeight || canvas.height || 1;
    const boxes = (data.boxes || []).map(b => ({
      normX: b.x / imgW,
      normY: b.y / imgH,
      normW: b.w / imgW,
      normH: b.h / imgH,
      text: b.text,
      confidence: b.confidence || 0.95,
      source: 'easyocr'
    }));

    return {
      text: data.text || '',
      boxes: boxes
    };
  }

  // -------------------------------------------------------------
  // Tesseract OCR Engine (Upgraded with Best LSTM & PSM Tuning)
  // -------------------------------------------------------------
  async function recognizeCanvasWithTesseract(canvas, lang, onProgress) {
    const autoPreprocess = els.chkAutoPreprocess ? els.chkAutoPreprocess.checked : true;
    const autoBengaliFix = els.chkAutoBengaliFix ? els.chkAutoBengaliFix.checked : true;
    const accuracyMode = els.tessAccuracyMode ? els.tessAccuracyMode.value : 'best';
    const psm = els.tessPsmMode ? parseInt(els.tessPsmMode.value, 10) : 3;

    // 1. Smart canvas preprocessing for optimal text recognition
    let ocrCanvas = canvas;
    if (autoPreprocess) {
      ocrCanvas = prepareCanvasForOcr(canvas);
    }

    // 2. Select traineddata CDN URL (tessdata_best gives dramatically higher accuracy)
    const langPath =
      accuracyMode === 'best'
        ? 'https://tessdata.projectnaptha.com/4.0.0_best'
        : 'https://tessdata.projectnaptha.com/4.0.0_fast';

    const logHandler = m => {
      if (state.cancelRequested) return;
      if (m.status === 'loading tesseract core') {
        showProgress(10, 'ইঞ্জিন লোড হচ্ছে...', 'Tesseract Core প্রসেসর চালু হচ্ছে...');
      } else if (m.status === 'loading language traineddata') {
        const p = Math.round((m.progress || 0) * 100);
        const modeLabel = accuracyMode === 'best' ? 'হাই-কোয়ালিটি tessdata_best' : 'স্ট্যান্ডার্ড';
        showProgress(
          15 + (m.progress || 0) * 35,
          'ডিকশনারি ডাউনলোড হচ্ছে...',
          `${modeLabel} মডেল লোড হচ্ছে (${p}%)...`
        );
      } else if (m.status === 'initializing tesseract' || m.status === 'initialized tesseract') {
        showProgress(55, 'ইনিশিয়ালাইজ করা হচ্ছে...', 'অপটিক্যাল রিকগনিশন শুরু হচ্ছে...');
      } else if (m.status === 'recognizing text') {
        if (onProgress) onProgress(m.progress || 0);
      }
    };

    let extractedText = '';
    let tessData = null;
    let worker = null;

    try {
      if (typeof Tesseract.createWorker === 'function') {
        worker = await Tesseract.createWorker(lang, 1, {
          langPath: langPath,
          logger: logHandler
        });

        await worker.setParameters({
          tessedit_pageseg_mode: psm,
          preserve_interword_spaces: '1',
          user_defined_dpi: '300'
        });

        const res = await worker.recognize(ocrCanvas);
        tessData = res.data;
        extractedText = res.data && res.data.text ? res.data.text : '';
      } else {
        const res = await Tesseract.recognize(ocrCanvas, lang, {
          langPath: langPath,
          logger: logHandler
        });
        tessData = res.data;
        extractedText = res.data && res.data.text ? res.data.text : '';
      }
    } catch (err) {
      console.warn('Tesseract best worker error, falling back to default:', err);
      // Fallback if 4.0.0_best has network issue
      try {
        const fallbackRes = await Tesseract.recognize(ocrCanvas, lang, {
          logger: logHandler
        });
        tessData = fallbackRes.data;
        extractedText = fallbackRes.data && fallbackRes.data.text ? fallbackRes.data.text : '';
      } catch (fallbackErr) {
        throw new Error(`Tesseract OCR ত্রুটি: ${fallbackErr.message || fallbackErr}`);
      }
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch (e) {}
      }
    }

    // 3. Smart Bengali text post-processing cleanup
    if (autoBengaliFix && (lang.includes('ben') || !lang.includes('eng'))) {
      extractedText = cleanBengaliOcrText(extractedText);
    }

    const boxes = [];
    if (tessData && tessData.lines) {
      tessData.lines.forEach(l => {
        if (!l.text || !l.text.trim()) return;
        boxes.push({
          normX: l.bbox.x0 / ocrCanvas.width,
          normY: l.bbox.y0 / ocrCanvas.height,
          normW: (l.bbox.x1 - l.bbox.x0) / ocrCanvas.width,
          normH: (l.bbox.y1 - l.bbox.y0) / ocrCanvas.height,
          text: l.text.trim(),
          confidence: (l.confidence || 85) / 100,
          source: 'tesseract'
        });
      });
    }

    return {
      text: extractedText,
      boxes: boxes
    };
  }

  // Smart Native PDF Text Extractor with Bounding Boxes
  async function extractNativePdfPageText(page, viewport) {
    const textContent = await page.getTextContent();
    if (!textContent || !textContent.items || textContent.items.length === 0) {
      return { text: '', boxes: [] };
    }

    const items = textContent.items.slice();
    items.sort((a, b) => {
      const yDiff = b.transform[5] - a.transform[5];
      if (Math.abs(yDiff) > 5) return yDiff;
      return a.transform[4] - b.transform[4];
    });

    const lines = [];
    let currentLine = [];
    let currentY = null;

    items.forEach(item => {
      const y = item.transform[5];
      if (currentY === null || Math.abs(y - currentY) > 6) {
        if (currentLine.length > 0) {
          lines.push(currentLine.join(' '));
        }
        currentLine = [item.str];
        currentY = y;
      } else {
        currentLine.push(item.str);
      }
    });

    if (currentLine.length > 0) {
      lines.push(currentLine.join(' '));
    }

    const boxes = [];
    if (viewport) {
      items.forEach(item => {
        if (!item.str || !item.str.trim()) return;
        const tx = item.transform[4];
        const ty = item.transform[5];
        const h = item.height || Math.hypot(item.transform[2], item.transform[3]) || 12;
        const p1 = viewport.convertToViewportPoint(tx, ty);
        const p2 = viewport.convertToViewportPoint(tx + (item.width || 20), ty + h);
        const minX = Math.min(p1[0], p2[0]);
        const minY = Math.min(p1[1], p2[1]);
        const boxW = Math.max(3, Math.abs(p2[0] - p1[0]));
        const boxH = Math.max(3, Math.abs(p2[1] - p1[1]));

        boxes.push({
          normX: minX / viewport.width,
          normY: minY / viewport.height,
          normW: boxW / viewport.width,
          normH: boxH / viewport.height,
          text: item.str.trim(),
          confidence: 1.0,
          source: 'native'
        });
      });
    }

    return {
      text: lines.join('\n').trim(),
      boxes: boxes
    };
  }

  async function renderHighResPdfCanvas(page) {
    const scale = 2.4;
    const viewport = page.getViewport({ scale, rotation: state.rotation });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await page.render({ canvasContext: ctx, viewport }).promise;

    if (state.filter !== 'none') {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      const len = d.length;
      let min = 255;
      let max = 0;
      for (let i = 0; i < len; i += 4) {
        const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const range = max - min || 1;
      for (let i = 0; i < len; i += 4) {
        const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const normalized = Math.min(255, Math.max(0, ((v - min) / range) * 255));
        d[i] = normalized;
        d[i + 1] = normalized;
        d[i + 2] = normalized;
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return canvas;
  }

  // -------------------------------------------------------------
  // Parse Custom PDF Page Range (e.g. "1-3, 5, 8")
  // -------------------------------------------------------------
  function parsePageRangeString(str, total) {
    const pages = new Set();
    const parts = str.split(/[,;\s]+/);
    parts.forEach(part => {
      part = part.trim();
      if (!part) return;
      if (part.includes('-')) {
        const segs = part.split('-');
        const start = parseInt(segs[0], 10);
        const end = parseInt(segs[1], 10);
        if (!isNaN(start) && !isNaN(end)) {
          const minP = Math.max(1, Math.min(start, end));
          const maxP = Math.min(total, Math.max(start, end));
          for (let p = minP; p <= maxP; p++) pages.add(p);
        }
      } else {
        const p = parseInt(part, 10);
        if (!isNaN(p) && p >= 1 && p <= total) pages.add(p);
      }
    });
    return Array.from(pages).sort((a, b) => a - b);
  }

  // -------------------------------------------------------------
  // Run Main Conversion Process
  // -------------------------------------------------------------
  async function startConversion() {
    if (!state.file || state.isProcessing) return;

    state.isProcessing = true;
    state.cancelRequested = false;
    els.convertBtn.disabled = true;
    updateOutputStatus('processing', 'প্রসেসিং চলছে...');

    let extractedText = '';
    const isEasyOcr = state.engine === 'easyocr';
    const isOllama = state.engine === 'ollama';

    // Clear output editor for live streaming
    els.outputText.value = '';
    updateTextStats();

    try {
      if (state.mode === 'image') {
        const canvas = state.docCanvas;

        if (isEasyOcr) {
          showProgress(20, 'EasyOCR ডিপ-লার্নিং শুরু হচ্ছে...', 'CRAFT মডেল দিয়ে টেক্সট এলাকা ডিটেক্ট হচ্ছে...');
          const lang = els.easyOcrLanguageSelect ? els.easyOcrLanguageSelect.value : 'bn+en';
          const paragraph = els.easyOcrParagraphMode ? els.easyOcrParagraphMode.value === 'paragraph' : true;
          showProgress(55, 'EasyOCR নিউরাল রিকগনিশন...', 'বাংলা/ইংরেজি অক্ষর ও বাক্য এক্সট্রাক্ট হচ্ছে...');
          const ocrRes = await recognizeCanvasWithEasyOCR(canvas, lang, paragraph);
          extractedText = ocrRes.text;
          state.pageBoxes['image'] = ocrRes.boxes;
          updateSelectionTrackerDisplay('image');
          els.outputText.value = extractedText;
          updateTextStats();
        } else if (isOllama) {
          showProgress(15, 'Ollama AI ভিশন শুরু হচ্ছে...', 'ছবি এনালাইসিস ও টেক্সট রিডিং চলছে...');
          extractedText = await recognizeWithOllama(canvas, (chunk, full) => {
            els.outputText.value = full;
            updateTextStats();
            showProgress(60, 'Ollama টেক্সট স্ট্রিমিং...', 'লাইভ টেক্সট জেনারেট হচ্ছে...');
          });
        } else {
          showProgress(5, 'ছবি প্রসেস করা হচ্ছে...', 'কন্ট্রাস্ট ও রেজোলিউশন চেক হচ্ছে...');
          const lang = els.languageSelect.value;
          const ocrRes = await recognizeCanvasWithTesseract(canvas, lang, p => {
            showProgress(
              55 + p * 42,
              'টেক্সট রিকগনিশন চলছে...',
              `অক্ষর ও যুক্তাক্ষর পড়া হচ্ছে (${Math.round(p * 100)}%)...`
            );
          });
          extractedText = ocrRes.text;
          state.pageBoxes['image'] = ocrRes.boxes;
          updateSelectionTrackerDisplay('image');
          els.outputText.value = extractedText;
          updateTextStats();
        }
      } else {
        // PDF Conversion
        if (!state.pdfDoc) {
          throw new Error('পিডিএফ ডকুমেন্ট লোড হয়নি। আবার আপলোড করুন।');
        }

        const total = state.pdfTotalPages || 1;
        const rangeChoice = els.pdfRangeSelect ? els.pdfRangeSelect.value : 'all';
        let pagesToProcess = [];

        if (rangeChoice === 'current') {
          pagesToProcess = [state.pdfCurrentPage];
        } else if (rangeChoice === 'first') {
          pagesToProcess = [1];
        } else if (rangeChoice === 'first3') {
          for (let i = 1; i <= Math.min(3, total); i++) pagesToProcess.push(i);
        } else if (rangeChoice === 'first5') {
          for (let i = 1; i <= Math.min(5, total); i++) pagesToProcess.push(i);
        } else if (rangeChoice === 'custom' && els.customRangeInput && els.customRangeInput.value.trim()) {
          pagesToProcess = parsePageRangeString(els.customRangeInput.value.trim(), total);
          if (pagesToProcess.length === 0) {
            for (let i = 1; i <= total; i++) pagesToProcess.push(i);
          }
        } else {
          // 'all': Process all pages from 1 to total
          for (let i = 1; i <= total; i++) pagesToProcess.push(i);
        }

        const forceOcr = els.chkForceOcrAllPages ? els.chkForceOcrAllPages.checked : true;
        const results = [];
        const totalToProcess = pagesToProcess.length;

        for (let idx = 0; idx < totalToProcess; idx++) {
          if (state.cancelRequested) break;
          const pNum = pagesToProcess[idx];

          const basePercent = (idx / totalToProcess) * 90;
          showProgress(
            basePercent + 5,
            `পৃষ্ঠা ${toBengaliNumber(pNum)} এর প্রসেসিং চলছে (${toBengaliNumber(idx + 1)}/${toBengaliNumber(totalToProcess)})...`,
            'টেক্সট এক্সট্রাক্ট করা হচ্ছে...'
          );

          const page = await state.pdfDoc.getPage(pNum);
          const viewport = page.getViewport({ scale: 1.6, rotation: state.rotation });

          // 1. Native selectable text check
          const nativeData = await extractNativePdfPageText(page, viewport);
          let pageText = nativeData.text || '';
          if (nativeData.boxes && nativeData.boxes.length > 0) {
            state.pageBoxes[pNum] = nativeData.boxes;
          }

          // 2. OCR Execution:
          // Run OCR if forceOcr is enabled, OR if native text is absent/too short (< 60 chars)
          const needsOcr = forceOcr || pageText.length < 60;

          if (needsOcr) {
            const highResCanvas = await renderHighResPdfCanvas(page);

            if (isEasyOcr) {
              showProgress(
                basePercent + 15,
                `পৃষ্ঠা ${toBengaliNumber(pNum)}: EasyOCR ডিপ-লার্নিং স্ক্যানিং...`,
                'ডিপ-লার্নিং মডেল দিয়ে পেজ পড়া হচ্ছে...'
              );
              const lang = els.easyOcrLanguageSelect ? els.easyOcrLanguageSelect.value : 'bn+en';
              const paragraph = els.easyOcrParagraphMode ? els.easyOcrParagraphMode.value === 'paragraph' : true;
              const ocrRes = await recognizeCanvasWithEasyOCR(highResCanvas, lang, paragraph);
              if (ocrRes.text && ocrRes.text.trim()) {
                pageText = ocrRes.text;
              }
              if (ocrRes.boxes && ocrRes.boxes.length > 0) {
                state.pageBoxes[pNum] = ocrRes.boxes;
              }
            } else if (isOllama) {
              showProgress(
                basePercent + 15,
                `পৃষ্ঠা ${toBengaliNumber(pNum)}: Ollama Vision রিডিং...`,
                'AI মডেল দিয়ে পেজ স্ক্যান হচ্ছে...'
              );
              pageText = await recognizeWithOllama(highResCanvas, (chunk, full) => {
                showProgress(basePercent + 40, `পৃষ্ঠা ${toBengaliNumber(pNum)} লাইভ স্ট্রিমিং...`, 'পড়া হচ্ছে...');
              });
            } else {
              const lang = els.languageSelect.value;
              const ocrRes = await recognizeCanvasWithTesseract(highResCanvas, lang, p => {
                const span = 80 / totalToProcess;
                showProgress(
                  basePercent + 10 + p * span,
                  `পৃষ্ঠা ${toBengaliNumber(pNum)} রিকগনিশন চলছে...`,
                  `পড়া হচ্ছে (${Math.round(p * 100)}%)...`
                );
              });
              if (ocrRes.text && ocrRes.text.trim()) {
                pageText = ocrRes.text;
              }
              if (ocrRes.boxes && ocrRes.boxes.length > 0) {
                state.pageBoxes[pNum] = ocrRes.boxes;
              }
            }
          }

          if (pNum === state.pdfCurrentPage) {
            updateSelectionTrackerDisplay(pNum);
          }

          results.push(`--- পৃষ্ঠা ${toBengaliNumber(pNum)} ---\n${pageText.trim()}`);
          els.outputText.value = results.join('\n\n');
          updateTextStats();
        }

        extractedText = results.join('\n\n').trim();
      }

      if (state.cancelRequested) {
        showToast('কনভার্সন থামানো হয়েছে।');
        updateOutputStatus('ready', 'কনভার্সন বাতিল হয়েছে');
        return;
      }

      showProgress(100, 'সম্পূর্ণ হয়েছে!', 'টেক্সট এডিটরের জন্য প্রস্তুত!');

      if (extractedText.trim()) {
        els.outputText.value = extractedText;
        updateTextStats();
        saveToHistory(state.file, extractedText);
        showToast('অভিনন্দন! সফলভাবে টেক্সট রূপান্তর হয়েছে।');
        updateOutputStatus('ready', `সফলভাবে রূপান্তর সম্পন্ন (${state.file.name})`);
      } else {
        els.outputText.value = 'কোনো পাঠযোগ্য লেখা পাওয়া যায়নি। অনুগ্রহ করে আরও স্পষ্ট ও সোজা ছবি দিয়ে চেষ্টা করুন।';
        updateTextStats();
        showToast('কোনো লেখা শনাক্ত করা যায়নি। স্পষ্ট ছবি দিন।', true);
        updateOutputStatus('error', 'কোনো লেখা পাওয়া যায়নি');
      }
    } catch (err) {
      console.error(err);
      if (err.name === 'AbortError') {
        showToast('কনভার্সন থামানো হয়েছে।');
        updateOutputStatus('ready', 'প্রসেস থামানো হয়েছে');
      } else {
        showToast(err.message || 'ওসিআর করার সময় সমস্যা হয়েছে।', true);
        updateOutputStatus('error', 'রূপান্তর ব্যর্থ হয়েছে');
      }
    } finally {
      state.isProcessing = false;
      state.abortController = null;
      els.convertBtn.disabled = !state.file;
      setTimeout(hideProgress, 1400);
    }
  }

  // Cancel / Stop Button
  els.btnCancelTask.addEventListener('click', () => {
    if (state.isProcessing) {
      state.cancelRequested = true;
      if (state.abortController) {
        state.abortController.abort();
      }
      showToast('থামানোর অনুরোধ পাঠানো হয়েছে...');
    }
  });

  els.convertBtn.addEventListener('click', startConversion);

  // -------------------------------------------------------------
  // HTML Escape Helper
  // -------------------------------------------------------------
  function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, m => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    }[m]));
  }

  // -------------------------------------------------------------
  // Text Selection Tracker & Visual Inspector Logic
  // -------------------------------------------------------------
  function renderHighlightBoxes(container, boxes, onBoxClick) {
    if (!container) return;
    container.innerHTML = '';
    if (!boxes || boxes.length === 0 || !state.showHighlights) {
      container.classList.add('hidden');
      return;
    }
    container.classList.remove('hidden');

    boxes.forEach((box, idx) => {
      const div = document.createElement('div');
      div.className = 'highlight-box';
      if (box.confidence < 0.7) div.classList.add('low-conf');
      div.style.left = `${(box.normX * 100).toFixed(2)}%`;
      div.style.top = `${(box.normY * 100).toFixed(2)}%`;
      div.style.width = `${Math.max(0.6, box.normW * 100).toFixed(2)}%`;
      div.style.height = `${Math.max(0.6, box.normH * 100).toFixed(2)}%`;
      div.dataset.index = idx;
      div.dataset.text = box.text;

      div.addEventListener('mouseenter', e => {
        showInspectTooltip(e, box, idx + 1);
        div.classList.add('active');
      });
      div.addEventListener('mousemove', e => {
        moveInspectTooltip(e);
      });
      div.addEventListener('mouseleave', () => {
        hideInspectTooltip();
        div.classList.remove('active');
      });

      div.addEventListener('click', e => {
        e.stopPropagation();
        if (typeof onBoxClick === 'function') {
          onBoxClick(box, idx);
        }
      });

      container.appendChild(div);
    });
  }

  function updateSelectionTrackerDisplay(key) {
    if (!els.selectionTrackerBox) return;
    const boxes = state.pageBoxes[key] || [];
    els.selectionTrackerBox.classList.remove('hidden');

    if (boxes.length > 0) {
      const isNative = boxes[0].source === 'native';
      const sourceLabel = isNative ? 'PDF টেক্সট লেয়ার' : (boxes[0].source === 'easyocr' ? 'EasyOCR ডিপ-লার্নিং' : 'Tesseract');
      els.selectionCountPill.className = 'selection-count-pill';
      els.selectionCountPill.textContent = `✓ ${toBengaliNumber(boxes.length)}টি সিলেক্টেড`;
      els.selectionStatusSubtext.textContent = `উৎস: ${sourceLabel} | ১০০% টেক্সট শনাক্ত হয়েছে। যাচাই করতে হাইলাইট বা ইন্সপেক্টর দেখুন।`;
    } else {
      els.selectionCountPill.className = 'selection-count-pill empty';
      els.selectionCountPill.textContent = '০টি সিলেক্টেড (স্ক্যান পাতা)';
      els.selectionStatusSubtext.textContent = 'পাতাটিতে ইমেজ রয়েছে। "টেক্সট রূপান্তর করুন" বাটনে চাপলে OCR প্রতিটি লেখা সিলেক্ট করবে।';
    }

    renderHighlightBoxes(els.textHighlightOverlay, boxes, box => {
      showToast(`সিলেক্টেড (${Math.round((box.confidence || 1) * 100)}%): "${box.text.substring(0, 35)}${box.text.length > 35 ? '...' : ''}"`);
    });
  }

  function showInspectTooltip(e, box, index) {
    if (!els.textInspectTooltip) return;
    const conf = Math.round((box.confidence || 1) * 100);
    const src = box.source === 'native' ? 'PDF টেক্সট লেয়ার' : (box.source === 'easyocr' ? 'EasyOCR' : 'Tesseract');
    els.textInspectTooltip.innerHTML = `
      <div style="font-size: 10px; color: #94a3b8; font-weight: 700; margin-bottom: 3px;">
        সিলেকশন #${toBengaliNumber(index)} • ${toBengaliNumber(conf)}% নিশ্চিত (${src})
      </div>
      <div style="font-weight: 600; color: #38bdf8; font-size: 12.5px;">
        ${escapeHtml(box.text)}
      </div>
    `;
    els.textInspectTooltip.classList.remove('hidden');
    moveInspectTooltip(e);
  }

  function moveInspectTooltip(e) {
    if (!els.textInspectTooltip || els.textInspectTooltip.classList.contains('hidden')) return;
    const tip = els.textInspectTooltip;
    const x = Math.min(window.innerWidth - tip.offsetWidth - 15, e.clientX + 14);
    const y = Math.min(window.innerHeight - tip.offsetHeight - 15, e.clientY + 14);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function hideInspectTooltip() {
    if (els.textInspectTooltip) {
      els.textInspectTooltip.classList.add('hidden');
    }
  }

  function toggleHighlights() {
    state.showHighlights = !state.showHighlights;
    const activeText = state.showHighlights ? 'হাইলাইট অন' : 'হাইলাইট অফ';

    if (els.btnToggleHighlights) {
      els.btnToggleHighlights.classList.toggle('active', state.showHighlights);
      if (els.btnToggleHighlightText) els.btnToggleHighlightText.textContent = activeText;
    }
    if (els.btnModalToggleHighlights) {
      els.btnModalToggleHighlights.classList.toggle('active', state.showHighlights);
      if (els.modalToggleHlText) els.modalToggleHlText.textContent = activeText;
    }

    const currentKey = state.mode === 'pdf' ? state.pdfCurrentPage : 'image';
    const boxes = state.pageBoxes[currentKey] || [];
    renderHighlightBoxes(els.textHighlightOverlay, boxes);

    if (els.pageInspectorModal && !els.pageInspectorModal.classList.contains('hidden')) {
      renderInspectorContent(state.inspectorPageNum, els.inspectorSearchInput ? els.inspectorSearchInput.value : '');
    }
  }

  async function openPageInspector() {
    const pageKey = state.mode === 'pdf' ? state.pdfCurrentPage : 'image';
    state.inspectorPageNum = pageKey;
    state.inspectorScale = 1.0;

    if (state.mode === 'pdf') {
      els.inspectorModalTitle.textContent = `পিডিএফ পৃষ্ঠা ${toBengaliNumber(state.pdfCurrentPage)} এর টেক্সট সিলেকশন ইন্সপেক্টর`;
      els.inspectorSubtitle.textContent = `মোট ${toBengaliNumber(state.pdfTotalPages)} পৃষ্ঠার মধ্যে পৃষ্ঠা ${toBengaliNumber(state.pdfCurrentPage)} এর প্রত্যেকটি টেক্সট সিলেকশন যাচাই করুন`;
    } else {
      els.inspectorModalTitle.textContent = `ছবির টেক্সট সিলেকশন ও রিকগনিশন ইন্সপেক্টর`;
      els.inspectorSubtitle.textContent = `ছবি থেকে প্রতিটি অক্ষর ও বাক্য সঠিকভাবে সিলেক্ট হয়েছে কিনা যাচাই করুন`;
    }

    els.pageInspectorModal.classList.remove('hidden');
    updateInspectorZoom();

    // Render high resolution document into inspectorCanvas
    if (state.mode === 'pdf' && state.pdfDoc) {
      try {
        const page = await state.pdfDoc.getPage(state.pdfCurrentPage);
        const viewport = page.getViewport({ scale: 2.0, rotation: state.rotation });
        els.inspectorCanvas.width = viewport.width;
        els.inspectorCanvas.height = viewport.height;
        const ctx = els.inspectorCanvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch (e) {
        console.error('Inspector render failed:', e);
      }
    } else if (state.docCanvas) {
      els.inspectorCanvas.width = state.docCanvas.width;
      els.inspectorCanvas.height = state.docCanvas.height;
      const ctx = els.inspectorCanvas.getContext('2d');
      ctx.drawImage(state.docCanvas, 0, 0);
    }

    if (els.inspectorSearchInput) els.inspectorSearchInput.value = '';
    renderInspectorContent(pageKey);
  }

  function renderInspectorContent(pageKey, filterQuery = '') {
    const allBoxes = state.pageBoxes[pageKey] || [];
    let boxes = allBoxes;

    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase();
      boxes = allBoxes.filter(b => b.text.toLowerCase().includes(q));
    }

    // Render boxes on inspector overlay
    renderHighlightBoxes(els.inspectorBoxOverlay, boxes, (box, idx) => {
      const itemEl = els.inspectorTextList.querySelector(`.inspector-text-item[data-index="${idx}"]`);
      if (itemEl) {
        els.inspectorTextList.querySelectorAll('.inspector-text-item').forEach(el => el.classList.remove('active'));
        itemEl.classList.add('active');
        itemEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    // Populate sidebar drawer
    els.drawerItemCount.textContent = `${toBengaliNumber(boxes.length)}টি`;
    els.coveragePercentLabel.textContent = allBoxes.length > 0 ? '১০০% দৃশ্যমান' : '০%';
    els.coverageBarFill.style.width = allBoxes.length > 0 ? '100%' : '0%';

    els.inspectorTextList.innerHTML = '';
    if (boxes.length === 0) {
      els.inspectorTextList.innerHTML = `
        <div style="text-align: center; padding: 25px 15px; color: var(--text-muted); font-size: 12px;">
          ${allBoxes.length === 0 ? '⚠️ এই পেজে এখনও কোনো টেক্সট সিলেক্ট হয়নি। মেইন স্ক্রিনে "টেক্সট রূপান্তর করুন" বাটনে চাপুন।' : '🔍 কোনো টেক্সট মেলেনি।'}
        </div>
      `;
      return;
    }

    boxes.forEach((b, idx) => {
      const item = document.createElement('div');
      item.className = 'inspector-text-item';
      item.dataset.index = idx;
      const conf = Math.round((b.confidence || 1) * 100);

      item.innerHTML = `
        <span class="inspector-item-num">${toBengaliNumber(idx + 1)}</span>
        <div class="inspector-item-content">
          <span class="inspector-item-text">${escapeHtml(b.text)}</span>
          <div class="inspector-item-meta">
            <span class="inspector-item-conf">✓ ${toBengaliNumber(conf)}% নিশ্চিত</span>
            <span>•</span>
            <span>${b.source === 'native' ? 'লেয়ার' : 'OCR'}</span>
          </div>
        </div>
        <button type="button" class="btn-item-copy" title="এই বাক্যটি কপি করুন">📋</button>
      `;

      item.querySelector('.btn-item-copy').addEventListener('click', e => {
        e.stopPropagation();
        navigator.clipboard.writeText(b.text);
        showToast('ক্লিপবোর্ডে কপি হয়েছে!');
      });

      item.addEventListener('mouseenter', () => {
        const boxDiv = els.inspectorBoxOverlay.querySelector(`.highlight-box[data-index="${idx}"]`);
        if (boxDiv) boxDiv.classList.add('active');
      });

      item.addEventListener('mouseleave', () => {
        const boxDiv = els.inspectorBoxOverlay.querySelector(`.highlight-box[data-index="${idx}"]`);
        if (boxDiv) boxDiv.classList.remove('active');
      });

      item.addEventListener('click', () => {
        els.inspectorTextList.querySelectorAll('.inspector-text-item').forEach(el => el.classList.remove('active'));
        item.classList.add('active');
        const boxDiv = els.inspectorBoxOverlay.querySelector(`.highlight-box[data-index="${idx}"]`);
        if (boxDiv) {
          boxDiv.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
          boxDiv.classList.add('active');
          setTimeout(() => boxDiv.classList.remove('active'), 1500);
        }
      });

      els.inspectorTextList.appendChild(item);
    });
  }

  function updateInspectorZoom() {
    els.inspectorZoomLevel.textContent = `${Math.round(state.inspectorScale * 100)}%`;
    if (els.inspectorCanvasWrapper) {
      els.inspectorCanvasWrapper.style.transform = `scale(${state.inspectorScale})`;
    }
  }

  function closePageInspector() {
    els.pageInspectorModal.classList.add('hidden');
    hideInspectTooltip();
  }

  // Bind Inspector Events
  if (els.btnOpenPageInspector) {
    els.btnOpenPageInspector.addEventListener('click', openPageInspector);
  }
  if (els.btnCloseInspector) {
    els.btnCloseInspector.addEventListener('click', closePageInspector);
  }
  if (els.pageInspectorModal) {
    els.pageInspectorModal.addEventListener('click', e => {
      if (e.target === els.pageInspectorModal) closePageInspector();
    });
  }
  if (els.btnToggleHighlights) {
    els.btnToggleHighlights.addEventListener('click', toggleHighlights);
  }
  if (els.btnModalToggleHighlights) {
    els.btnModalToggleHighlights.addEventListener('click', toggleHighlights);
  }
  if (els.btnInspectorZoomIn) {
    els.btnInspectorZoomIn.addEventListener('click', () => {
      state.inspectorScale = Math.min(3.0, state.inspectorScale + 0.25);
      updateInspectorZoom();
    });
  }
  if (els.btnInspectorZoomOut) {
    els.btnInspectorZoomOut.addEventListener('click', () => {
      state.inspectorScale = Math.max(0.5, state.inspectorScale - 0.25);
      updateInspectorZoom();
    });
  }
  if (els.btnInspectorZoomFit) {
    els.btnInspectorZoomFit.addEventListener('click', () => {
      state.inspectorScale = 1.0;
      updateInspectorZoom();
    });
  }
  if (els.inspectorSearchInput) {
    els.inspectorSearchInput.addEventListener('input', e => {
      renderInspectorContent(state.inspectorPageNum, e.target.value);
    });
  }
  if (els.btnInspectorCopyAll) {
    els.btnInspectorCopyAll.addEventListener('click', () => {
      const boxes = state.pageBoxes[state.inspectorPageNum] || [];
      if (boxes.length === 0) {
        showToast('কপি করার মতো কোনো টেক্সট নেই।', true);
        return;
      }
      const full = boxes.map(b => b.text).join('\n');
      navigator.clipboard.writeText(full);
      showToast('এই পেজের সমস্ত টেক্সট কপি হয়েছে!');
    });
  }

  if (els.pdfRangeSelect) {
    els.pdfRangeSelect.addEventListener('change', updatePdfRangeHint);
  }

  // Initialize App
  updateHistoryBadge();
  setMode('image');
  setEngine(state.engine || 'easyocr');
  updateOutputStatus('ready', 'ফাইল দেওয়ার অপেক্ষায়...');
  updateTextStats();

  // Initial connection check to Ollama
  setTimeout(() => {
    checkOllamaConnection(false);
  }, 300);

})();
