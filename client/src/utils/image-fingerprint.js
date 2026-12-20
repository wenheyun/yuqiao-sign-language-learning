export const FINGERPRINT_SIZE = 32;
const FINGERPRINT_LENGTH = FINGERPRINT_SIZE * FINGERPRINT_SIZE;

function createCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = FINGERPRINT_SIZE;
  canvas.height = FINGERPRINT_SIZE;
  return canvas;
}

function drawVector(context, source, sx, sy, sw, sh) {
  context.save();
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, FINGERPRINT_SIZE, FINGERPRINT_SIZE);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, sx, sy, sw, sh, 0, 0, FINGERPRINT_SIZE, FINGERPRINT_SIZE);
  context.restore();

  const { data } = context.getImageData(0, 0, FINGERPRINT_SIZE, FINGERPRINT_SIZE);
  const vector = new Array(FINGERPRINT_LENGTH);
  for (let i = 0; i < FINGERPRINT_LENGTH; i += 1) {
    const offset = i * 4;
    const alpha = data[offset + 3] / 255;
    // 透明像素按白底合成，避免 PNG 透明背景被当成纯黑。
    const red = data[offset] * alpha + 255 * (1 - alpha);
    const green = data[offset + 1] * alpha + 255 * (1 - alpha);
    const blue = data[offset + 2] * alpha + 255 * (1 - alpha);
    vector[i] = Math.round(0.299 * red + 0.587 * green + 0.114 * blue);
  }
  return vector;
}

function standardDeviation(vector) {
  const mean = vector.reduce((sum, value) => sum + value, 0) / vector.length;
  const variance = vector.reduce((sum, value) => sum + (value - mean) ** 2, 0) / vector.length;
  return Math.sqrt(variance);
}

/**
 * 在浏览器内把图片/视频帧缩放为多组 32×32 灰度指纹。
 * 除整图外额外取中心 85%、70%、55% 裁切，便于识别截图里只占一部分的图示。
 * 原图不会离开浏览器。
 */
export function computeFingerprints(source) {
  const width = source.naturalWidth || source.videoWidth || source.width;
  const height = source.naturalHeight || source.videoHeight || source.height;
  if (!width || !height) throw new Error('无法读取图片尺寸');

  const canvas = createCanvas();
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('当前浏览器不支持 Canvas 图像处理');

  const scales = [1, 0.85, 0.7, 0.55];
  const vectors = scales.map((scale) => {
    const sw = width * scale;
    const sh = height * scale;
    return drawVector(context, source, (width - sw) / 2, (height - sh) / 2, sw, sh);
  });

  const detail = standardDeviation(vectors[0]);
  if (detail < 2.5) throw new Error('图片几乎没有可比较的细节，请换一张清晰的手语图示');
  return vectors;
}

export async function loadImageFile(file) {
  if (!file) throw new Error('请选择一张图片');
  const looksLikeImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name || '');
  if (!looksLikeImage) throw new Error('只支持图片文件（JPG、PNG、WEBP 等）');
  if (file.size > 10 * 1024 * 1024) throw new Error('图片不能超过 10MB');

  // 使用 data URL 而不是 blob URL：服务端 CSP 只允许 self/data/https 图片，
  // data URL 可避免上传预览被安全策略拦截。
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片读取失败，请重试'));
    reader.readAsDataURL(file);
  });

  const image = new Image();
  image.decoding = 'async';
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('图片解码失败，请换一张 JPG 或 PNG'));
      image.src = dataUrl;
    });
    return {
      source: image,
      dataUrl,
      width: image.naturalWidth,
      height: image.naturalHeight,
      release: () => { image.src = ''; },
    };
  } catch (error) {
    throw error;
  }
}

export function computeFingerprintsFromVideo(video) {
  if (!video || !video.videoWidth) throw new Error('摄像头画面尚未就绪');
  return computeFingerprints(video);
}