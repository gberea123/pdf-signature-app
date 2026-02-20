// --- 전역 변수 설정 ---
const pdfUploadInput = document.getElementById('pdf-upload');
const pdfRenderArea = document.getElementById('pdf-render-area');
const selectionBox = document.getElementById('selection-box');
const startSignBtn = document.getElementById('start-sign-btn');
const downloadSignedPdfBtn = document.getElementById('download-signed-pdf-btn');

const fullscreenSigPad = document.getElementById('fullscreen-signature-pad');
const fullscreenSigCanvas = document.getElementById('fullscreen-sig-canvas');
const fsCtx = fullscreenSigCanvas.getContext('2d');

let currentPdfDoc = null; // 현재 로드된 PDF 문서 객체
let selectedPdfFile = null; // 현재 선택된 PDF 파일
let selectedPageNum = 1; // 현재 선택된 페이지 (단일 페이지 서명용)
let selectedRect = { x: 0, y: 0, width: 0, height: 0 }; // 서명 영역 (PDF 좌표 기준)
let signatureBase64 = null; // 서명 이미지 데이터 (Base64)

// --- 풀스크린 서명 패드 로직 ---
let isDrawing = false;
fsCtx.strokeStyle = "#000";
fsCtx.lineWidth = 8;
fsCtx.lineCap = "round";

fullscreenSigCanvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    fsCtx.beginPath();
    const rect = fullscreenSigCanvas.getBoundingClientRect();
    fsCtx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
});

fullscreenSigCanvas.addEventListener('mousemove', (e) => {
    if (isDrawing) {
        const rect = fullscreenSigCanvas.getBoundingClientRect();
        fsCtx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
        fsCtx.stroke();
    }
});

fullscreenSigCanvas.addEventListener('mouseup', () => {
    isDrawing = false;
});
fullscreenSigCanvas.addEventListener('mouseout', () => { // 캔버스 밖으로 나가면 그리기 종료
    isDrawing = false;
});


function clearFullscreenSig() {
    fsCtx.clearRect(0, 0, fullscreenSigCanvas.width, fullscreenSigCanvas.height);
}

function saveFullscreenSig() {
    signatureBase64 = fullscreenSigCanvas.toDataURL('image/png');
    fullscreenSigPad.style.display = 'none'; // 서명 패드 닫기
    downloadSignedPdfBtn.style.display = 'inline-block'; // 다운로드 버튼 표시
    alert("서명이 성공적으로 저장되었습니다!");
    // 미리보기 이미지 생성
    let previewImg = document.getElementById('sig-preview');
    if (!previewImg) {
        previewImg = document.createElement('img');
        previewImg.id = 'sig-preview';
        previewImg.style.position = 'absolute';
        previewImg.style.pointerEvents = 'none'; // 클릭 방해 안되게
        pdfRenderArea.appendChild(previewImg);
    }
    
    // 미리보기 위치와 크기를 선택 영역과 일치시킴
    previewImg.src = signatureBase64;
    previewImg.style.left = selectionBox.style.left;
    previewImg.style.top = selectionBox.style.top;
    previewImg.style.width = selectionBox.style.width;
    previewImg.style.height = selectionBox.style.height;

    fullscreenSigPad.style.display = 'none';
    downloadSignedPdfBtn.style.display = 'inline-block';
}

function cancelFullscreenSig() {
    clearFullscreenSig();
    signatureBase64 = null; // 서명 데이터 초기화
    fullscreenSigPad.style.display = 'none'; // 서명 패드 닫기
    alert("서명이 취소되었습니다.");
}

// --- PDF 렌더링 및 영역 선택 로직 ---

// PDF 파일 선택 이벤트
pdfUploadInput.addEventListener('change', async (event) => {
    selectedPdfFile = event.target.files[0];
    if (!selectedPdfFile) return;

    const fileReader = new FileReader();
    fileReader.onload = async () => {
        const typedArray = new Uint8Array(fileReader.result);
        currentPdfDoc = await pdfjsLib.getDocument(typedArray).promise;
        renderPdfPage(selectedPageNum); // 첫 페이지 렌더링
    };
    fileReader.readAsArrayBuffer(selectedPdfFile);
});

// 특정 페이지 렌더링 함수
async function renderPdfPage(pageNum) {
    pdfRenderArea.innerHTML = ''; // 기존 페이지들 지우기
    const page = await currentPdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 }); // 스케일 조절
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    pdfRenderArea.appendChild(canvas);
    pdfRenderArea.appendChild(selectionBox); // selectionBox가 항상 위에 있도록 다시 추가

    await page.render({ canvasContext: context, viewport: viewport }).promise;

    // --- 영역 선택 이벤트 리스너 ---
    let isSelecting = false;
    let startX, startY;

    canvas.addEventListener('mousedown', (e) => {
        isSelecting = true;
        selectionBox.style.display = 'block';
        startX = e.offsetX;
        startY = e.offsetY;
        selectionBox.style.left = startX + 'px';
        selectionBox.style.top = startY + 'px';
        selectionBox.style.width = '0px';
        selectionBox.style.height = '0px';
        startSignBtn.style.display = 'none'; // 선택 시작 시 버튼 숨김
    });

    canvas.addEventListener('mousemove', (e) => {
        if (!isSelecting) return;
        const currentX = e.offsetX;
        const currentY = e.offsetY;

        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);
        const left = Math.min(startX, currentX);
        const top = Math.min(startY, currentY);

        selectionBox.style.left = left + 'px';
        selectionBox.style.top = top + 'px';
        selectionBox.style.width = width + 'px';
        selectionBox.style.height = height + 'px';

        // PDF 좌표계로 변환하여 저장
        selectedRect = {
            x: left,
            y: canvas.height - (top + height), // PDF는 Y축이 아래에서 시작
            width: width,
            height: height
        };
    });

    canvas.addEventListener('mouseup', () => {
        isSelecting = false;
        if (selectedRect.width > 10 && selectedRect.height > 10) { // 너무 작은 영역은 무시
            startSignBtn.style.display = 'inline-block'; // 서명 시작 버튼 표시
        } else {
            selectionBox.style.display = 'none'; // 작은 영역은 선택 해제
            startSignBtn.style.display = 'none';
        }
    });
}

// 서명 시작 버튼 클릭 시
startSignBtn.addEventListener('click', () => {
    if (selectedRect.width === 0 || selectedRect.height === 0) {
        alert("먼저 PDF에서 서명할 영역을 드래그하여 선택해주세요.");
        return;
    }
    // 풀스크린 서명 패드 보여주기
    fullscreenSigPad.style.display = 'flex';
    clearFullscreenSig(); // 기존 서명 지우기
});


// --- PDF에 서명 삽입 및 다운로드 로직 ---
downloadSignedPdfBtn.addEventListener('click', async () => {
    if (!currentPdfDoc || !selectedPdfFile || !signatureBase64) {
        alert("PDF 파일 선택, 영역 지정, 서명까지 완료해야 합니다.");
        return;
    }

    const fileReader = new FileReader();
    fileReader.onload = async function() {
        const existingPdfBytes = new Uint8Array(this.result);
        const { PDFDocument, rgb, StandardFonts } = PDFLib;

        const pdfDoc = await PDFDocument.load(existingPdfBytes);
        const pages = pdfDoc.getPages();
        const firstPage = pages[selectedPageNum - 1]; // 선택된 페이지 (현재는 첫 페이지)

        // 캔버스 서명 이미지를 PDF에 임베드
        const signatureImage = await pdfDoc.embedPng(signatureBase64);

        // PDF 페이지의 실제 크기
        const { width: pageWidth, height: pageHeight } = firstPage.getSize();
        
        // PDF 좌표계에 맞춰 서명 이미지 그리기
        firstPage.drawImage(signatureImage, {
            x: selectedRect.x,
            y: selectedRect.y, // PDFlib은 Y축이 아래에서 위로
            width: selectedRect.width,
            height: selectedRect.height,
        });

        // 수정된 PDF 저장 및 다운로드
        const modifiedPdfBytes = await pdfDoc.save();
        const blob = new Blob([modifiedPdfBytes], { type: 'application/pdf' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = "signed_document.pdf";
        link.click();

        alert("서명된 PDF가 다운로드됩니다!");
        // 다운로드 후 UI 초기화 (선택 사항)
        selectionBox.style.display = 'none';
        startSignBtn.style.display = 'none';
        downloadSignedPdfBtn.style.display = 'none';
        signatureBase64 = null;
    };
    fileReader.readAsArrayBuffer(selectedPdfFile);
});

// 초기화 시 필요한 부분
window.onload = () => {
    selectionBox.style.display = 'none';
    startSignBtn.style.display = 'none';
    downloadSignedPdfBtn.style.display = 'none';
    fullscreenSigPad.style.display = 'none';
};
// 터치 이벤트 대응 (모바일/태블릿)
fullscreenSigCanvas.addEventListener('touchstart', (e) => {
    isDrawing = true;
    const rect = fullscreenSigCanvas.getBoundingClientRect();
    const touch = e.touches[0];
    fsCtx.beginPath();
    fsCtx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
    // 터치 시 화면 스크롤 방지
    if (e.target == fullscreenSigCanvas) e.preventDefault();
}, { passive: false });

fullscreenSigCanvas.addEventListener('touchmove', (e) => {
    if (!isDrawing) return;
    const rect = fullscreenSigCanvas.getBoundingClientRect();
    const touch = e.touches[0];
    fsCtx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
    fsCtx.stroke();
    if (e.target == fullscreenSigCanvas) e.preventDefault();
}, { passive: false });

fullscreenSigCanvas.addEventListener('touchend', () => {
    isDrawing = false;
});