# AcmoOCR — EasyOCR & Tesseract.js Bengali–English OCR Converter (Smart Image & PDF to Text)

A modern, fast, and accurate OCR web application built for cyber cafés, offices, and everyday productivity. It integrates 2 powerful offline OCR engines: **EasyOCR (Deep Learning)** and **Tesseract.js**.

---

## 🌟 Core OCR Engines

### 1. 🔥 EasyOCR (Python Deep-Learning Engine — Best for Bengali & English)
- Powered by CRAFT text detection and a ResNet-BiLSTM neural network.
- Highly accurate for Bengali conjuncts (*juktakkhor*), cyber café receipts, memos, and scanned documents.
- Pre-loaded in memory for near-instant local processing.

### 2. ⚡ Tesseract.js (Offline Local Browser Engine)
- Runs offline OCR directly in the browser without any server calls.
- Upgraded `tessdata_best` high-accuracy models with Bengali auto-correction.

---

## ✨ Additional Features

### 3. 🛠️ Image Pre-Processing & Quality Control
- **Rotate:** Straighten tilted images by rotating 90° left or right.
- **Auto-Contrast:** Remove old or yellowed paper backgrounds to make text sharper.
- **Binarize (B&W):** Convert to a clean white background with crisp dark text to significantly boost accuracy.

### 4. 📄 Smart PDF Processing
- Ultra-fast paragraph extraction for digital PDFs.
- Automatic high-resolution page-by-page OCR reading for scanned PDFs.
- Page navigation and range selection (First Page, 3 Pages, 5 Pages, or All Pages).

### 5. 📷 Camera & Clipboard Support
- **Clipboard Paste (`Ctrl + V`):** Paste screenshots or copied images directly to load them instantly.
- **Webcam / Camera:** Live document scanning and photo capture.
- **Demo Test:** One-click test run using a sample document.

### 6. 📑 Export & Editing Tools
- 📋 One-click text **Copy**
- 📄 **TXT** file download (with UTF-8 BOM so Bengali characters never break)
- 📑 **Word (`.doc`)** file download (directly editable in Microsoft Word)
- 🖨️ **Print / Save as PDF**
- ✂️ Remove extra blank lines, join broken lines, and **Find & Replace**

---

## 📦 Prerequisites & Installation

1. **Node.js** (v18 or later) — Required to run the local server (`server.js`).
   - No `npm install` is needed; the server uses only built-in Node.js modules.
2. **Python 3** (Recommended: Python 3.10–3.12) — Required for the **EasyOCR** engine.
   - *(Optional if you only plan to use the browser-based **Tesseract.js** engine.)*

### Setup Python Environment (for EasyOCR)

Create a virtual environment named `.venv` in the project folder and install the required Python packages:

```bash
python -m venv .venv
```

Activate the virtual environment and install dependencies:

- **Windows (Command Prompt / PowerShell):**
  ```powershell
  .venv\Scripts\activate
  pip install easyocr pillow numpy
  ```
- **Linux / macOS:**
  ```bash
  source .venv/bin/activate
  pip install easyocr pillow numpy
  ```

> **Note:** On first run, EasyOCR will automatically download the Bengali (`bn`) and English (`en`) deep-learning models. Alternatively, on Windows you can run **`AcmoOCR-Setup.exe`** for guided installation.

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
