# AcmoOCR — EasyOCR, Ollama AI Vision & Bengali–English OCR Converter (Smart Image & PDF to Text)

A modern, fast, and accurate OCR web application built for cyber cafés, offices, and everyday productivity. It integrates 3 powerful OCR engines: **EasyOCR (Deep Learning)**, **Ollama AI Vision**, and **Tesseract.js**.

---

## 🌟 Core OCR Engines

### 1. 🔥 EasyOCR (Python Deep-Learning Engine — Best for Bengali & English)
- Powered by CRAFT text detection and a ResNet-BiLSTM neural network.
- Highly accurate for Bengali conjuncts (*juktakkhor*), cyber café receipts, memos, and scanned documents.
- Pre-loaded in memory for near-instant local processing.

### 2. 🦙 Ollama AI Vision Engine (Ultra-Accurate AI OCR)
- Supports local Vision models (such as `llava`, `llama3.2-vision`, `minicpm-v`, `llava-phi3`, `moondream`).
- **Live Token Streaming:** Output appears in real time in the editor as the AI reads the document.
- **4 Specialized Prompt Modes:** Verbatim Text, Preserve Layout, Table & Data Extraction, and Handwriting & Receipts.

### 3. ⚡ Tesseract.js (Offline Local Browser Engine)
- Runs offline OCR directly in the browser without any server calls.
- Upgraded `tessdata_best` high-accuracy models with Bengali auto-correction.

---

## ✨ Additional Features

### 4. 🛠️ Image Pre-Processing & Quality Control
- **Rotate:** Straighten tilted images by rotating 90° left or right.
- **Auto-Contrast:** Remove old or yellowed paper backgrounds to make text sharper.
- **Binarize (B&W):** Convert to a clean white background with crisp dark text to significantly boost accuracy.

### 5. 📄 Smart PDF Processing
- Ultra-fast paragraph extraction for digital PDFs.
- Automatic high-resolution page-by-page AI reading for scanned PDFs.
- Page navigation and range selection (First Page, 3 Pages, 5 Pages, or All Pages).

### 6. 📷 Camera & Clipboard Support
- **Clipboard Paste (`Ctrl + V`):** Paste screenshots or copied images directly to load them instantly.
- **Webcam / Camera:** Live document scanning and photo capture.
- **Demo Test:** One-click test run using a sample document.

### 7. 📑 Export & Editing Tools
- 📋 One-click text **Copy**
- 📄 **TXT** file download (with UTF-8 BOM so Bengali characters never break)
- 📑 **Word (`.doc`)** file download (directly editable in Microsoft Word)
- 🖨️ **Print / Save as PDF**
- ✂️ Remove extra blank lines, join broken lines, and **Find & Replace**

---

## 🚀 How to Run

### Method 1: One-Click Launch (Recommended)
Double-click **`Start-AcmoOCR.bat`** in the project folder.
It will automatically start the local server and open `http://localhost:5000` in your browser.

### Method 2: From Terminal or Command Prompt
```bash
node server.js
```
Then open `http://localhost:5000` in your browser.

---

## 🦙 Which Models Are Needed for Ollama OCR?

Ollama supports open-source vision models. Download any of the following models once from your terminal:

1. **`llava` (7B — Most popular and well-balanced):**
   ```bash
   ollama run llava
   ```
2. **`llava-phi3` (3.8B — Lightweight and fast, ideal for 4 GB RAM or GPU):**
   ```bash
   ollama run llava-phi3
   ```
3. **`llama3.2-vision` (11B — Meta's latest, highly accurate vision model):**
   ```bash
   ollama run llama3.2-vision
   ```
4. **`minicpm-v` (8B — Very strong for OCR and multilingual text):**
   ```bash
   ollama run minicpm-v
   ```

Once a model is installed, click the **"Refresh Models"** button in **AcmoOCR** and the model will appear in the list, ready for OCR!
