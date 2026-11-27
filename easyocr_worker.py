"""
AcmoOCR — EasyOCR Persistent Worker
Loads EasyOCR models once in memory for ultra-fast, zero-startup-delay OCR.
Communicates with server.js via JSON lines over stdin/stdout.
"""

import sys
import json
import base64
import io
import os
import warnings

# Ensure UTF-8 encoding for stdin, stdout, and stderr (especially on Windows)
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stdin, 'reconfigure'):
    sys.stdin.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# Suppress PyTorch and EasyOCR deprecation warnings
warnings.filterwarnings('ignore')
os.environ['PYTHONWARNINGS'] = 'ignore'

from PIL import Image
import numpy as np

# Global Readers Cache
READERS = {}

def get_reader(lang_mode):
    global READERS
    if lang_mode == 'bn':
        langs = ['bn']
    elif lang_mode == 'en':
        langs = ['en']
    else:
        langs = ['bn', 'en']
    
    key = '-'.join(sorted(langs))
    if key not in READERS:
        import easyocr
        # Initialize EasyOCR Reader
        READERS[key] = easyocr.Reader(langs, gpu=False, verbose=False)
    return READERS[key]

def clean_bengali_text(text):
    if not text:
        return ""
    import re
    # Replace pipe with Dari after Bengali character
    text = re.sub(r'([অ-হড়-য়া-ৌ্০-৯])\s*\|\s*', r'\1। ', text)
    text = re.sub(r'([অ-হড়-য়া-ৌ্০-৯])\s*!(?=\s|$|\n)', r'\1। ', text)
    # Re-attach detached vowel signs
    text = re.sub(r'([অ-হড়-য়])\s+([ািীুূৃেৈোৌ])', r'\1\2', text)
    # Re-attach detached halants
    text = re.sub(r'([অ-হড়-য়])\s*্\s*([অ-হড়-য়])', r'\1্\2', text)
    # Normalize spaces
    text = re.sub(r'[ \t]+', ' ', text)
    return text.strip()

def process_image(base64_str, lang_mode='bn+en', paragraph=True):
    # Remove data:image/...;base64, prefix if present
    if ',' in base64_str:
        base64_str = base64_str.split(',', 1)[1]
    
    img_bytes = base64.b64decode(base64_str)
    pil_img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
    np_img = np.array(pil_img)
    img_h, img_w = np_img.shape[:2]

    reader = get_reader(lang_mode)
    
    # Run EasyOCR
    # paragraph=True merges bounding boxes that are horizontally adjacent into coherent sentences
    results = reader.readtext(np_img, paragraph=paragraph, detail=1)

    extracted_lines = []
    boxes = []
    for item in results:
        conf = 1.0
        # If detail=1 and paragraph=True: item is ([bbox], text) or ([bbox], text, conf)
        if len(item) == 2:
            bbox, text = item
        elif len(item) == 3:
            bbox, text, conf = item
        else:
            bbox = []
            text = str(item)
        
        cleaned = clean_bengali_text(text)
        if cleaned:
            extracted_lines.append(cleaned)
            try:
                poly = [[float(pt[0]), float(pt[1])] for pt in bbox]
                if poly:
                    xs = [pt[0] for pt in poly]
                    ys = [pt[1] for pt in poly]
                    min_x, max_x = min(xs), max(xs)
                    min_y, max_y = min(ys), max(ys)
                    boxes.append({
                        "x": round(min_x, 1),
                        "y": round(min_y, 1),
                        "w": round(max_x - min_x, 1),
                        "h": round(max_y - min_y, 1),
                        "polygon": poly,
                        "text": cleaned,
                        "confidence": round(float(conf), 3) if conf is not None else 1.0
                    })
            except Exception:
                pass

    full_text = "\n\n".join(extracted_lines) if paragraph else "\n".join(extracted_lines)
    return full_text, len(extracted_lines), boxes, img_w, img_h

def main():
    # Pre-load default reader
    try:
        get_reader('bn+en')
        # Signal to server.js that worker is ready
        sys.stdout.write(json.dumps({"status": "ready", "engine": "easyocr", "version": "1.7.2"}) + "\n")
        sys.stdout.flush()
    except Exception as e:
        sys.stderr.write(f"Error preloading EasyOCR: {e}\n")
        sys.stdout.write(json.dumps({"status": "error", "engine": "easyocr", "error": str(e)}) + "\n")
        sys.stdout.flush()

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            req_id = req.get("id")
            action = req.get("action", "ocr")

            if action == "ping":
                res = {"id": req_id, "status": "pong"}
            elif action == "ocr":
                b64 = req.get("image", "")
                lang_mode = req.get("lang", "bn+en")
                paragraph = req.get("paragraph", True)
                
                text, line_count, boxes, img_w, img_h = process_image(b64, lang_mode, paragraph)
                res = {
                    "id": req_id,
                    "success": True,
                    "text": text,
                    "lineCount": line_count,
                    "boxes": boxes,
                    "imageWidth": img_w,
                    "imageHeight": img_h
                }
            else:
                res = {"id": req_id, "success": False, "error": f"Unknown action: {action}"}

        except Exception as e:
            res = {
                "id": req.get("id") if 'req' in locals() and isinstance(req, dict) else None,
                "success": False,
                "error": str(e)
            }

        sys.stdout.write(json.dumps(res, ensure_ascii=False) + "\n")
        sys.stdout.flush()

if __name__ == "__main__":
    main()
