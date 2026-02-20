// --- 전역 변수 설정 ---
const pdfUploadInput = document.getElementById('pdf-upload');
const pdfRenderArea = document.getElementById('pdf-render-area');
const selectionBox = document.getElementById('selection-box');
const startSignBtn = document.getElementById('start-sign-btn');
const downloadSignedPdfBtn = document.getElementById('download-signed-pdf-btn');

const fullscreenSigPad = document.getElementById('fullscreen-signature-pad');
const fullscreenSigCanvas = document.getElementById('fullscreen-sig-canvas');
const fsCtx = fullscreenSigCanvas.getContext('2d');

let currentPdfDoc = null; 
let selectedPdfFile = null; 
let selectedPageNum = 1; 
let selectedRect = { x: 0, y: 0, width: 0, height: 0 }; 
let signatureBase64 = null; 

// --- 1. 풀스크린 서명 패드 로직 (마우스 & 터치 통합) ---
let isDrawing = false;
fsCtx.strokeStyle = "#000";
fsCtx.lineWidth = 8;
fsCtx.lineCap = "round";

const getPos = (e) => {
    const rect = fullscreenSigCanvas.getBoundingClientRect();
    if (e.touches) {
        return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
    }
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
};

const startDraw = (e) => {
    isDrawing = true;
    const pos = getPos(e);
    fsCtx.beginPath();
    fsCtx.moveTo(pos.x, pos.y);
    if (e.cancelable) e.preventDefault();
};

const moveDraw = (e) => {
    if (!isDrawing) return;
    const pos = getPos(e);
    fsCtx.lineTo(pos.x, pos.y);
    fsCtx.stroke();
    if (e.cancelable) e.preventDefault();
};

const endDraw = () => isDrawing = false;

fullscreenSigCanvas.addEventListener('mousedown', startDraw);
fullscreenSigCanvas.addEventListener('mousemove', moveDraw);
window.addEventListener('mouseup', endDraw);

fullscreenSigCanvas.addEventListener('touchstart', startDraw, { passive: false });
fullscreenSigCanvas.addEventListener('touchmove', moveDraw, { passive: false });
fullscreenSigCanvas.addEventListener('touchend', endDraw);

function clearFullscreenSig() {
    fsCtx.clearRect(0, 0, fullscreenSigCanvas.width, fullscreenSigCanvas.height);
}

function saveFullscreenSig() {
    signatureBase64 = fullscreenSigCanvas.toDataURL('image/png');
    
    // 미리보기 이미지 로직
    let previewImg = document.getElementById('sig-preview');
    if (!previewImg) {
        previewImg = document.createElement('img');
        previewImg.id = 'sig-preview';
        previewImg.style.position = 'absolute';
        previewImg.style.pointerEvents = 'none';
        previewImg.style.zIndex = "10";
    }
    pdfRenderArea.appendChild(previewImg); // 렌더 영역에 다시 붙여줌
    
    previewImg.src = signatureBase64;
    previewImg.style.left = selectionBox.style.left;
    previewImg.style.top = selectionBox.style.top;
    previewImg.style.width = selectionBox.style.width;
    previewImg.style.height = selectionBox.style.height;

    fullscreenSigPad.style.display = 'none';
    downloadSignedPdfBtn.style.display = 'inline-block';
    alert("서명이 완료되었습니다!");
}

function cancelFullscreenSig() {
    clearFullscreenSig();
    signatureBase64 = null;
    fullscreenSigPad.style.display = 'none';
}

// --- 2. PDF 렌더링 및 영역 선택 (마우스 & 터치) ---

pdfUploadInput.addEventListener('change', async (event) => {
    selectedPdfFile = event.target.files[0];
    if (!selectedPdfFile) return;
    const fileReader = new FileReader();
    fileReader.onload = async () => {
        const typedArray = new Uint8Array(fileReader.result);
        currentPdfDoc = await pdfjsLib.getDocument(typedArray).promise;
        renderPdfPage(selectedPageNum);
    };
    fileReader.readAsArrayBuffer(selectedPdfFile);
});

async function renderPdfPage(pageNum) {
    pdfRenderArea.innerHTML = ''; 
    const page = await currentPdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 }); 
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    pdfRenderArea.appendChild(canvas);
    pdfRenderArea.appendChild(selectionBox); 

    await page.render({ canvasContext: context, viewport: viewport }).promise;

    let isSelecting = false;
    let startX, startY;

    const startSelect = (e) => {
        isSelecting = true;
        selectionBox.style.display = 'block';
        const rect = canvas.getBoundingClientRect();
        const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
        const y = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;
        startX = x; startY = y;
        selectionBox.style.left = startX + 'px';
        selectionBox.style.top = startY + 'px';
        selectionBox.style.width = '0px';
        selectionBox.style.height = '0px';
        if (e.cancelable && e.touches) e.preventDefault();
    };

    const moveSelect = (e) => {
        if (!isSelecting) return;
        const rect = canvas.getBoundingClientRect();
        const curX = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
        const curY = (e.touches ? e.touches[0].clientY : e.clientY) - rect.top;

        const width = Math.abs(curX - startX);
        const height = Math.abs(curY - startY);
        const left = Math.min(startX, curX);
        const top = Math.min(startY, curY);

        selectionBox.style.left = left + 'px';
        selectionBox.style.top = top + 'px';
        selectionBox.style.width = width + 'px';
        selectionBox.style.height = height + 'px';

        selectedRect = { x: left, y: canvas.height - (top + height), width: width, height: height };
        if (e.cancelable && e.touches) e.preventDefault();
    };

    const endSelect = () => {
        isSelecting = false;
        startSignBtn.style.display = (selectedRect.width > 10) ? 'inline-block' : 'none';
    };

    canvas.addEventListener('mousedown', startSelect);
    window.addEventListener('mousemove', moveSelect);
    window.addEventListener('mouseup', endSelect);

    canvas.addEventListener('touchstart', startSelect, { passive: false });
    canvas.addEventListener('touchmove', moveSelect, { passive: false });
    canvas.addEventListener('touchend', endSelect);
}

startSignBtn.addEventListener('click', () => {
    fullscreenSigPad.style.display = 'flex';
    clearFullscreenSig();
});

// --- 3. PDF 저장 ---
downloadSignedPdfBtn.addEventListener('click', async () => {
    const fileReader = new FileReader();
    fileReader.onload = async function() {
        const { PDFDocument } = PDFLib;
        const pdfDoc = await PDFDocument.load(new Uint8Array(this.result));
        const firstPage = pdfDoc.getPages()[selectedPageNum - 1];
        const signatureImage = await pdfDoc.embedPng(signatureBase64);

        firstPage.drawImage(signatureImage, {
            x: selectedRect.x,
            y: selectedRect.y,
            width: selectedRect.width,
            height: selectedRect.height,
        });

        const modifiedPdfBytes = await pdfDoc.save();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([modifiedPdfBytes], { type: 'application/pdf' }));
        link.download = "signed_document.pdf";
        link.click();
    };
    fileReader.readAsArrayBuffer(selectedPdfFile);
});

window.onload = () => {
    selectionBox.style.display = 'none';
    startSignBtn.style.display = 'none';
    downloadSignedPdfBtn.style.display = 'none';
    fullscreenSigPad.style.display = 'none';
};