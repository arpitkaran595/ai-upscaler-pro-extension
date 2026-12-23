// AI Upscaler Pro - Core Logic
import { pipeline, env } from './transformers.js';

// Optimize for WebGPU if available
env.allowLocalModels = false;
env.useBrowserCache = true;

const dropArea = document.getElementById('drop-area');
const gpuText = document.getElementById('pta-gpu-text');
const gpuDot = document.getElementById('pta-gpu-indicator');
const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressStatus = document.getElementById('progress-status');
const progressPercent = document.getElementById('progress-percent');

let upscalerPipe = null;

function updateProgress(status, percent) {
    progressContainer.style.display = 'block';
    progressStatus.textContent = status;
    progressBar.style.width = `${percent}%`;
    progressPercent.textContent = `${Math.round(percent)}%`;
}

// Initialize Model
async function initAI() {
    try {
        gpuText.textContent = 'LOADING AI MODEL...';
        gpuDot.style.background = '#fbbf24'; // Yellow for loading
        gpuDot.style.boxShadow = '0 0 10px #fbbf24';

        const progressCallback = (data) => {
            if (data.status === 'progress') {
                updateProgress(`DOWNLOADING ${data.file.toUpperCase()}`, data.progress);
            } else if (data.status === 'done') {
                // Keep progress bar visible but maybe reset or hide after a delay
                setTimeout(() => {
                    if (!upscalerPipe) return; // Still loading others?
                    progressContainer.style.display = 'none';
                }, 1000);
            }
        };

        // Using Swin2SR for high-quality texture reconstruction
        upscalerPipe = await pipeline('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', {
            device: 'webgpu', // Attempt WebGPU for local performance
            progress_callback: progressCallback
        });

        gpuText.textContent = 'WebGPU ACTIVE (FREE)';
        gpuDot.style.background = '#0ea5e9'; // Blue for ready
        gpuDot.style.boxShadow = '0 0 10px #0ea5e9';
    } catch (err) {
        console.warn('WebGPU failed, falling back to CPU:', err);
        gpuText.textContent = 'CPU MODE (SLOWER)';
        gpuDot.style.background = '#94a3b8';

        // Fallback to WASM (CPU)
        upscalerPipe = await pipeline('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', {
            progress_callback: (data) => {
                if (data.status === 'progress') {
                    updateProgress(`DOWNLOADING ${data.file.toUpperCase()}`, data.progress);
                }
            }
        });
    }
}

initAI();

const fileInput = document.getElementById('file-input');
const selectBtn = document.getElementById('select-btn');
const controls = document.getElementById('controls');
const processBtn = document.getElementById('process-btn');
const resultContainer = document.getElementById('result-container');
const canvas = document.getElementById('result-canvas');
const ctx = canvas.getContext('2d');

let selectedFile = null;

// --- UI Event Listeners ---

selectBtn.onclick = () => fileInput.click();

fileInput.onchange = (e) => {
    const file = e.target.files[0];
    if (file) handleFile(file);
};

dropArea.onclick = () => fileInput.click();

dropArea.ondragover = (e) => {
    e.preventDefault();
    dropArea.style.borderColor = '#0ea5e9';
    dropArea.style.background = 'rgba(14, 165, 233, 0.05)';
};

dropArea.ondragleave = () => {
    dropArea.style.borderColor = 'rgba(255, 255, 255, 0.1)';
    dropArea.style.background = 'rgba(255, 255, 255, 0.02)';
};

dropArea.ondrop = (e) => {
    e.preventDefault();
    dropArea.style.borderColor = 'rgba(255, 255, 255, 0.1)';
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
};

// --- Mode Toggles ---
document.querySelectorAll('.pta-toggle-btn').forEach(btn => {
    btn.onclick = () => {
        document.querySelector('.pta-toggle-btn.active').classList.remove('active');
        btn.classList.add('active');
    };
});

// --- Core Functions ---

function handleFile(file) {
    selectedFile = file;
    dropArea.style.display = 'none';
    controls.style.display = 'flex';

    // Show a preview or just the label
    const label = controls.querySelector('.pta-label');
    label.textContent = `SELECTED: ${file.name.toUpperCase()}`;
}

processBtn.onclick = async () => {
    if (!selectedFile) return;

    processBtn.disabled = true;
    processBtn.textContent = 'PROCESSING...';

    try {
        if (selectedFile.type.startsWith('image/')) {
            await upscaleImage(selectedFile);
        } else if (selectedFile.type.startsWith('video/')) {
            alert('Video upscaling is a heavy task and will be implemented frame-by-frame in the next update!');
        }
    } catch (err) {
        console.error(err);
        alert('Upscaling failed: ' + err.message);
    } finally {
        processBtn.disabled = false;
        processBtn.textContent = 'ENHANCE NOW';
    }
};

async function upscaleImage(file) {
    if (!upscalerPipe) {
        alert('AI Model is still loading. Please wait a moment.');
        return;
    }

    const imgUrl = URL.createObjectURL(file);

    updateProgress('ENHANCING IMAGE...', 30); // Start progress

    // Result handling
    const output = await upscalerPipe(imgUrl);

    updateProgress('FINALIZING...', 90);
    // For Transformers.js image-to-image, it typically returns a RawImage object

    const canvas = document.getElementById('result-canvas');
    const ctx = canvas.getContext('2d');

    // Convert RawImage to Canvas
    const processedImg = await output.toCanvas();

    canvas.width = processedImg.width;
    canvas.height = processedImg.height;
    ctx.drawImage(processedImg, 0, 0);

    controls.style.display = 'none';
    progressContainer.style.display = 'none';
    resultContainer.style.display = 'block';

    // Download Logic
    document.getElementById('download-btn').onclick = () => {
        const link = document.createElement('a');
        link.download = `upscaled_${file.name}`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    };
}
