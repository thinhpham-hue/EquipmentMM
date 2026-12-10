import { loadBitmap } from './photos';
import { parseSubDevices } from './Helpers';

// Đọc mã trên nhãn thiết bị từ ảnh chụp (OCR chạy ngay trên máy bằng Tesseract.js, miễn phí).
// Tesseract tải bộ nhận dạng (~vài MB) ở lần dùng đầu, các lần sau trình duyệt dùng lại.

const CHARACTER_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/'; // '/' có trong nhãn mã cũ (VD: S16/35)
const MAX_IMAGE_SIDE = 2400; // đủ nét để đọc chữ nhỏ trên nhãn, không quá nặng cho điện thoại
const MIN_IMAGE_SIDE = 2400; // ảnh nhỏ thì phóng to lên: Tesseract đọc tốt hơn khi chữ to
const MIN_TOKEN_LENGTH = 8; // chuỗi ngắn hơn không đủ để đoán là mã thiết bị
const FUZZY_MIN_LENGTH = 10; // đoán gần đúng chỉ với chuỗi đủ dài, tránh khớp bừa

// OCR hay nhầm các ký tự trông giống nhau. Đưa cả chữ đọc được lẫn mã trong kho về cùng một dạng
// để so: O/Q -> 0, I/L -> 1, S -> 5, B -> 8, Z -> 2, G -> 6. Bỏ dấu gạch, khoảng trắng.
const LOOKALIKE_CHARACTERS = { O: '0', Q: '0', I: '1', L: '1', S: '5', B: '8', Z: '2', G: '6' };

export const toComparableCode = (text) =>
  (text || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[OQILSBZG]/g, (character) => LOOKALIKE_CHARACTERS[character]);

const isDigit = (character) => character >= '0' && character <= '9';

// Danh sách mọi mã có thể xuất hiện trên nhãn -> món sẽ được thêm vào show.
// Gồm: mã thiết bị, mã cũ (nhãn chưa dán lại), mã thiết bị con (TX1, RX… -> cả bộ), mã thẻ nhớ.
export function buildLabelIndex(equipmentList, sdCardList) {
  const entries = [];
  const addEntry = (code, target) => {
    const comparable = toComparableCode(code);
    if (comparable.length >= MIN_TOKEN_LENGTH) entries.push({ comparable, code, ...target });
  };
  const splitLegacyIds = (legacyId) =>
    String(legacyId || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);

  equipmentList.forEach((equipment) => {
    const target = { kind: 'equipment', itemId: equipment.id };
    addEntry(equipment.id, { ...target, source: 'id' });
    splitLegacyIds(equipment.legacyId).forEach((legacyId) => addEntry(legacyId, { ...target, source: 'legacy' }));
    parseSubDevices(equipment.subDevices).forEach((subDevice) => {
      addEntry(subDevice.id, { ...target, source: 'sub' });
      splitLegacyIds(subDevice.legacyId).forEach((legacyId) => addEntry(legacyId, { ...target, source: 'sub' }));
    });
  });
  sdCardList.forEach((card) => addEntry(card.id, { kind: 'sdCard', itemId: card.id, source: 'id' }));

  // Mã dài so trước, để "...-15" không bị nhận nhầm thành "...-1"
  return entries.sort((left, right) => right.comparable.length - left.comparable.length);
}

// Khoảng cách chỉnh sửa (Levenshtein), dừng sớm khi đã vượt ngưỡng
function editDistance(first, second, limit) {
  if (Math.abs(first.length - second.length) > limit) return limit + 1;
  let previousRow = Array.from({ length: second.length + 1 }, (_, index) => index);
  for (let row = 1; row <= first.length; row++) {
    const currentRow = [row];
    let rowMinimum = row;
    for (let column = 1; column <= second.length; column++) {
      const cost = first[row - 1] === second[column - 1] ? 0 : 1;
      const value = Math.min(previousRow[column] + 1, currentRow[column - 1] + 1, previousRow[column - 1] + cost);
      currentRow.push(value);
      rowMinimum = Math.min(rowMinimum, value);
    }
    if (rowMinimum > limit) return limit + 1;
    previousRow = currentRow;
  }
  return previousRow[second.length];
}

// Khoảng cách nhỏ nhất giữa token và một đoạn bất kỳ nằm trong code (token là "một phần" của mã:
// nhãn bị che, bị cắt mép, hoặc nhãn 2 dòng mà OCR chỉ đọc được 1 dòng).
function partialDistance(token, code, limit) {
  let previousRow = new Array(code.length + 1).fill(0); // bắt đầu ở vị trí nào trong mã cũng được
  for (let row = 1; row <= token.length; row++) {
    const currentRow = [row];
    let rowMinimum = row;
    for (let column = 1; column <= code.length; column++) {
      const cost = token[row - 1] === code[column - 1] ? 0 : 1;
      const value = Math.min(previousRow[column] + 1, currentRow[column - 1] + 1, previousRow[column - 1] + cost);
      currentRow.push(value);
      rowMinimum = Math.min(rowMinimum, value);
    }
    if (rowMinimum > limit) return limit + 1;
    previousRow = currentRow;
  }
  return Math.min(...previousRow);
}

const PARTIAL_MIN_LENGTH = 7; // phần mã đọc được phải đủ dài mới đoán
const MAX_PARTIAL_CANDIDATES = 4; // phần mã khớp với quá nhiều món (VD chỉ đọc được "128GB-V30") thì bỏ

// Tìm mã trong chữ OCR đọc được. Trả về [{ entry, certain, readText, partial?, candidateCount? }].
// certain = true: khớp đúng từng ký tự (sau khi chuẩn hóa). false: gần đúng, cần người kiểm tra.
// partial = true: chỉ đọc được 1 phần mã, đây là 1 trong các mã có chứa phần đó.
export function findLabelCodes(ocrText, labelIndex) {
  const matches = [];
  const certainIds = new Set();
  const lines = (ocrText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const findExact = (comparableLine, readText) => {
    labelIndex.forEach((entry) => {
      let position = comparableLine.indexOf(entry.comparable);
      while (position !== -1) {
        // Ký tự ngay sau mã không được là số (tránh "-1" khớp vào "-15")
        const nextCharacter = comparableLine[position + entry.comparable.length];
        if (!nextCharacter || !isDigit(nextCharacter)) {
          matches.push({ entry, certain: true, readText });
          certainIds.add(entry.itemId);
          // Che phần đã khớp để mã ngắn hơn không khớp lại chính chỗ này
          comparableLine =
            comparableLine.slice(0, position) +
            '#'.repeat(entry.comparable.length) +
            comparableLine.slice(position + entry.comparable.length);
          break;
        }
        position = comparableLine.indexOf(entry.comparable, position + 1);
      }
    });
    return comparableLine;
  };

  // 1. Khớp chính xác từng dòng
  const maskedLines = lines.map((line) => ({ line, comparable: findExact(toComparableCode(line), line) }));
  // 2. Nhãn in 2 dòng (VD "MM-SD" / "128GB-V30-265"): ghép từng cặp dòng liền nhau rồi khớp lại
  lines.slice(1).forEach((line, index) => {
    const joined = `${lines[index]} ${line}`;
    findExact(toComparableCode(joined), joined);
  });

  // 3. Phần còn lại: OCR đọc sai vài ký tự, hoặc chỉ đọc được 1 phần mã
  maskedLines.forEach(({ line, comparable }) => {
    comparable
      .split('#')
      .filter((token) => token.length >= PARTIAL_MIN_LENGTH)
      .forEach((token) => {
        // 3a. Cả mã, sai tối đa 1-3 ký tự. Chỉ nhận khi đúng 1 mã gần nhất, không đoán.
        if (token.length >= FUZZY_MIN_LENGTH) {
          const limit = token.length >= 16 ? 3 : token.length >= 12 ? 2 : 1;
          let best = null;
          let runnerUpDistance = Infinity;
          labelIndex.forEach((entry) => {
            const distance = editDistance(token, entry.comparable, limit);
            if (distance > limit) return;
            if (!best || distance < best.distance) {
              if (best && best.entry.itemId !== entry.itemId) runnerUpDistance = best.distance;
              best = { entry, distance };
            } else if (entry.itemId !== best.entry.itemId) {
              runnerUpDistance = Math.min(runnerUpDistance, distance);
            }
          });
          if (best && runnerUpDistance > best.distance) {
            if (!certainIds.has(best.entry.itemId)) matches.push({ entry: best.entry, certain: false, readText: line });
            return;
          }
        }

        // 3b. Một phần mã (nhãn bị che / cắt): tìm các mã có chứa phần này, cho phép sai 1-2 ký tự với phần dài
        const limit = token.length >= 14 ? 2 : token.length >= 10 ? 1 : 0;
        let bestDistance = limit + 1;
        let candidates = [];
        labelIndex.forEach((entry) => {
          if (entry.comparable.length < token.length) return;
          const distance = partialDistance(token, entry.comparable, limit);
          if (distance < bestDistance) {
            bestDistance = distance;
            candidates = [entry];
          } else if (distance === bestDistance && distance <= limit) {
            candidates.push(entry);
          }
        });
        const candidateIds = [...new Set(candidates.map((entry) => entry.itemId))];
        // Phần này thuộc mã đã khớp chính xác (VD dòng "MM-SD" của nhãn 2 dòng) -> bỏ qua
        if (!candidateIds.length || candidateIds.some((itemId) => certainIds.has(itemId))) return;
        if (candidateIds.length > MAX_PARTIAL_CANDIDATES) return;
        candidateIds.forEach((itemId) => {
          const entry = candidates.find((candidate) => candidate.itemId === itemId);
          matches.push({ entry, certain: false, partial: true, candidateCount: candidateIds.length, readText: line });
        });
      });
  });

  return matches;
}

const OCR_FILTER = 'grayscale(1) contrast(1.4)';

// Vẽ ảnh (hoặc 1 vùng của ảnh) ra canvas để đưa cho OCR: đổi kích thước, xoay, chuyển xám tăng tương phản.
// margin: viền trắng thêm quanh vùng cắt (Tesseract đọc kém khi chữ sát mép ảnh).
export function drawForReading(bitmap, region, scale, rotationDegrees = 0, margin = 0) {
  const width = Math.max(1, Math.round(region.width * scale));
  const height = Math.max(1, Math.round(region.height * scale));
  const sideways = rotationDegrees % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = (sideways ? height : width) + margin * 2;
  canvas.height = (sideways ? width : height) + margin * 2;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.filter = OCR_FILTER;
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotationDegrees * Math.PI) / 180);
  context.drawImage(bitmap, region.x, region.y, region.width, region.height, -width / 2, -height / 2, width, height);
  return canvas;
}

// Cắt 1 nhãn ra canvas riêng: nắn thẳng theo góc nghiêng của nhãn, phóng to, thêm viền trắng.
// extraRotation = 180 để đọc nhãn bị lộn ngược.
export function drawLabelForReading(bitmap, region, extraRotation = 0, cleanEdges = false) {
  const scale = Math.min(LABEL_TEXT_HEIGHT / region.thickness, 2400 / region.length, 6);
  const margin = Math.round(LABEL_TEXT_HEIGHT * 0.3);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(region.length * scale)) + margin * 2;
  canvas.height = Math.max(1, Math.round(region.thickness * scale)) + margin * 2;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  // Chỉ vẽ phần giấy nhãn, phần thân máy tối xung quanh để trắng
  context.beginPath();
  context.rect(margin, margin, canvas.width - margin * 2, canvas.height - margin * 2);
  context.clip();
  context.filter = OCR_FILTER;
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(((extraRotation - region.angle) * Math.PI) / 180);
  context.scale(scale, scale);
  context.drawImage(bitmap, -region.centerX, -region.centerY);
  stretchLevels(canvas, margin);
  if (cleanEdges) removeEdgeDarkness(canvas, margin);
  return canvas;
}

// Tự cân sáng vùng nhãn: giấy -> trắng, chữ -> đen. Giúp đọc được ảnh chụp thiếu sáng / nhãn hơi ngả màu.
function stretchLevels(canvas, margin) {
  const context = canvas.getContext('2d');
  const image = context.getImageData(margin, margin, canvas.width - margin * 2, canvas.height - margin * 2);
  const pixels = image.data;
  const histogram = new Uint32Array(256);
  for (let index = 0; index < pixels.length; index += 4) histogram[pixels[index]]++;
  const total = pixels.length / 4;
  const levelAt = (fraction) => {
    let count = 0;
    for (let level = 0; level < 256; level++) {
      count += histogram[level];
      if (count >= total * fraction) return level;
    }
    return 255;
  };
  const dark = levelAt(0.03);
  const light = levelAt(0.6); // phần lớn vùng nhãn là giấy
  if (light - dark < 20) return; // không đủ tương phản để cân
  for (let index = 0; index < pixels.length; index += 4) {
    const value = Math.max(0, Math.min(255, ((pixels[index] - dark) * 255) / (light - dark)));
    pixels[index] = value;
    pixels[index + 1] = value;
    pixels[index + 2] = value;
  }
  context.putImageData(image, margin, margin);
}

// Xóa các mảng tối dính vào mép vùng cắt
// (thân máy / thân lens lọt vào khi nhãn dán trên mặt cong). Chữ trên nhãn không chạm mép nên được giữ.
function removeEdgeDarkness(canvas, margin) {
  const context = canvas.getContext('2d');
  const width = canvas.width - margin * 2;
  const height = canvas.height - margin * 2;
  if (width < 3 || height < 3) return;
  const image = context.getImageData(margin, margin, width, height);
  const pixels = image.data;

  // Ngưỡng Otsu: chia điểm ảnh thành 2 nhóm sáng/tối tách nhau rõ nhất
  const histogram = new Uint32Array(256);
  for (let index = 0; index < pixels.length; index += 4) histogram[pixels[index]]++;
  const total = width * height;
  let weightedTotal = 0;
  for (let level = 0; level < 256; level++) weightedTotal += level * histogram[level];
  let darkWeight = 0;
  let darkSum = 0;
  let bestSeparation = -1;
  let threshold = 128;
  for (let level = 0; level < 256; level++) {
    darkWeight += histogram[level];
    if (!darkWeight) continue;
    const lightWeight = total - darkWeight;
    if (!lightWeight) break;
    darkSum += level * histogram[level];
    const darkMean = darkSum / darkWeight;
    const lightMean = (weightedTotal - darkSum) / lightWeight;
    const separation = darkWeight * lightWeight * (darkMean - lightMean) ** 2;
    if (separation > bestSeparation) {
      bestSeparation = separation;
      threshold = level;
    }
  }

  const isDark = new Uint8Array(total);
  for (let index = 0; index < total; index++) isDark[index] = pixels[index * 4] <= threshold ? 1 : 0;

  // Loang từ mép vào qua các điểm tối liền nhau -> đó là nền tối, không phải chữ
  const isBackground = new Uint8Array(total);
  const stack = new Int32Array(total);
  let stackSize = 0;
  const pushIfDark = (index) => {
    if (isDark[index] && !isBackground[index]) {
      isBackground[index] = 1;
      stack[stackSize++] = index;
    }
  };
  for (let column = 0; column < width; column++) {
    pushIfDark(column);
    pushIfDark((height - 1) * width + column);
  }
  for (let row = 0; row < height; row++) {
    pushIfDark(row * width);
    pushIfDark(row * width + width - 1);
  }
  while (stackSize) {
    const index = stack[--stackSize];
    const column = index % width;
    if (column > 0) pushIfDark(index - 1);
    if (column < width - 1) pushIfDark(index + 1);
    if (index >= width) pushIfDark(index - width);
    if (index < total - width) pushIfDark(index + width);
  }

  // Nền tối -> trắng; chữ giữ nguyên độ xám để không bị bào mỏng nét
  for (let index = 0; index < total; index++) {
    if (!isBackground[index]) continue;
    pixels[index * 4] = 255;
    pixels[index * 4 + 1] = 255;
    pixels[index * 4 + 2] = 255;
  }
  context.putImageData(image, margin, margin);
  stretchLevels(canvas, margin);
}

function wholeImageScale(bitmap) {
  const longSide = Math.max(bitmap.width, bitmap.height);
  return longSide > MAX_IMAGE_SIDE ? MAX_IMAGE_SIDE / longSide : longSide < MIN_IMAGE_SIDE ? MIN_IMAGE_SIDE / longSide : 1;
}

// ----- Tìm vùng nhãn trong ảnh -----
// Nhãn là mảng giấy sáng, gần như không màu, hình chữ nhật dẹt, bên trong có chữ tối.
// Ảnh chụp thật thì nhãn thường chỉ chiếm phần nhỏ, xung quanh là thân máy nhiều chi tiết làm OCR đọc
// ra toàn chữ rác. Tìm trước các vùng nhãn rồi cắt riêng, phóng to từng vùng thì đọc chính xác hơn nhiều.
const ANALYSIS_SIDE = 520; // ảnh thu nhỏ để dò vùng nhãn cho nhanh
const BRIGHTNESS_THRESHOLDS = [185, 150]; // nhãn đủ sáng / nhãn hơi tối; thêm 1 ngưỡng theo độ sáng của chính ảnh
const MAX_LABEL_REGIONS = 12;
const LABEL_TEXT_HEIGHT = 170; // chiều cao (px) mỗi vùng nhãn sau khi phóng to để đọc

// Lấp các khe nhỏ trong mặt nạ giấy (nét chữ, chữ bị nhòe khi ảnh mờ) để cả nhãn liền thành 1 mảng:
// nở ra rồi co lại theo hình vuông bán kính radius, làm theo hàng rồi theo cột cho nhanh.
function closeGaps(mask, width, height, radius) {
  const spread = (source, keepIfAny) => {
    const horizontal = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        let value = keepIfAny ? 0 : 1;
        for (let offset = -radius; offset <= radius; offset++) {
          const neighbour = Math.min(width - 1, Math.max(0, column + offset));
          const bit = source[row * width + neighbour];
          if (keepIfAny ? bit : !bit) {
            value = keepIfAny ? 1 : 0;
            break;
          }
        }
        horizontal[row * width + column] = value;
      }
    }
    const result = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        let value = keepIfAny ? 0 : 1;
        for (let offset = -radius; offset <= radius; offset++) {
          const neighbour = Math.min(height - 1, Math.max(0, row + offset));
          const bit = horizontal[neighbour * width + column];
          if (keepIfAny ? bit : !bit) {
            value = keepIfAny ? 1 : 0;
            break;
          }
        }
        result[row * width + column] = value;
      }
    }
    return result;
  };
  return spread(spread(mask, true), false);
}

export function findLabelRegions(bitmap) {
  const scale = Math.min(1, ANALYSIS_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;

  const brightness = new Uint8Array(width * height);
  const colorfulness = new Uint8Array(width * height);
  for (let index = 0; index < width * height; index++) {
    const red = pixels[index * 4];
    const green = pixels[index * 4 + 1];
    const blue = pixels[index * 4 + 2];
    brightness[index] = (red * 299 + green * 587 + blue * 114) / 1000;
    colorfulness[index] = Math.max(red, green, blue) - Math.min(red, green, blue);
  }

  // Ảnh chụp thiếu sáng: giấy trắng cũng chỉ xám. Lấy thêm ngưỡng theo vùng sáng nhất của ảnh.
  const histogram = new Uint32Array(256);
  brightness.forEach((value) => histogram[value]++);
  let brightestCount = 0;
  let brightLevel = 255;
  while (brightLevel > 0 && brightestCount < width * height * 0.03) brightestCount += histogram[brightLevel--];
  const thresholds = [...new Set([...BRIGHTNESS_THRESHOLDS, Math.round(brightLevel * 0.75)])].filter((value) => value >= 60);

  const candidates = [];
  thresholds.forEach((threshold) => {
    const rawPaper = new Uint8Array(width * height);
    for (let index = 0; index < width * height; index++) {
      rawPaper[index] = brightness[index] >= threshold && colorfulness[index] <= 45 ? 1 : 0;
    }
    const isPaper = closeGaps(rawPaper, width, height, 2);
    const visited = new Uint8Array(width * height);
    const stack = new Int32Array(width * height);
    for (let startIndex = 0; startIndex < width * height; startIndex++) {
      if (!isPaper[startIndex] || visited[startIndex]) continue;
      // Gom các điểm sáng liền nhau thành 1 mảng
      let stackSize = 0;
      let pixelCount = 0;
      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;
      let paperBrightnessSum = 0;
      let paperPixelCount = 0;
      let left = width;
      let right = 0;
      let top = height;
      let bottom = 0;
      stack[stackSize++] = startIndex;
      visited[startIndex] = 1;
      while (stackSize) {
        const index = stack[--stackSize];
        const column = index % width;
        const row = (index - column) / width;
        pixelCount++;
        sumX += column;
        sumY += row;
        sumXX += column * column;
        sumYY += row * row;
        sumXY += column * row;
        if (rawPaper[index]) {
          paperBrightnessSum += brightness[index];
          paperPixelCount++;
        }
        if (column < left) left = column;
        if (column > right) right = column;
        if (row < top) top = row;
        if (row > bottom) bottom = row;
        const neighbours = [
          column > 0 ? index - 1 : -1,
          column < width - 1 ? index + 1 : -1,
          row > 0 ? index - width : -1,
          row < height - 1 ? index + width : -1
        ];
        neighbours.forEach((neighbour) => {
          if (neighbour >= 0 && isPaper[neighbour] && !visited[neighbour]) {
            visited[neighbour] = 1;
            stack[stackSize++] = neighbour;
          }
        });
      }

      const boxWidth = right - left + 1;
      const boxHeight = bottom - top + 1;
      if (Math.min(boxWidth, boxHeight) < 5 || Math.max(boxWidth, boxHeight) < 20) continue; // quá nhỏ
      if (boxWidth * boxHeight > width * height * 0.25) continue; // quá lớn: tường, giấy nền…

      // Hướng và kích thước thật của mảng giấy (kể cả khi nhãn dán nghiêng), tính từ phân bố điểm
      const centerX = sumX / pixelCount;
      const centerY = sumY / pixelCount;
      const varianceX = sumXX / pixelCount - centerX * centerX;
      const varianceY = sumYY / pixelCount - centerY * centerY;
      const covariance = sumXY / pixelCount - centerX * centerY;
      const spread = Math.sqrt(((varianceX - varianceY) / 2) ** 2 + covariance ** 2);
      const majorVariance = (varianceX + varianceY) / 2 + spread;
      const minorVariance = Math.max(0.01, (varianceX + varianceY) / 2 - spread);
      // Hình chữ nhật đặc cạnh a có phương sai a²/12
      const length = Math.sqrt(12 * majorVariance);
      const thickness = Math.sqrt(12 * minorVariance);
      const angle = (Math.atan2(2 * covariance, varianceX - varianceY) / 2) * (180 / Math.PI);
      const aspectRatio = length / thickness;
      if (thickness < 4 || aspectRatio < 1.6 || aspectRatio > 16) continue; // nhãn mã là dải dẹt
      if (pixelCount / (length * thickness) < 0.7) continue; // không phải mảng chữ nhật đặc (đã lấp khe chữ)

      // Bên trong mảng giấy phải có chữ: điểm tối hơn hẳn màu giấy của chính nhãn này
      // (so tương đối để vẫn nhận ra khi ảnh thiếu sáng hoặc chữ bị nhòe thành xám)
      const textLevel = (paperBrightnessSum / Math.max(1, paperPixelCount)) * 0.8;
      const cosine = Math.cos((angle * Math.PI) / 180);
      const sine = Math.sin((angle * Math.PI) / 180);
      let insideCount = 0;
      let darkCount = 0;
      for (let row = top; row <= bottom; row++) {
        for (let column = left; column <= right; column++) {
          const along = (column - centerX) * cosine + (row - centerY) * sine;
          const across = -(column - centerX) * sine + (row - centerY) * cosine;
          if (Math.abs(along) > length / 2 || Math.abs(across) > thickness / 2) continue;
          insideCount++;
          if (brightness[row * width + column] < textLevel) darkCount++;
        }
      }
      const darkRatio = darkCount / Math.max(1, insideCount);
      if (darkRatio < 0.015 || darkRatio > 0.45) continue;

      candidates.push({
        x: left / scale,
        y: top / scale,
        width: boxWidth / scale,
        height: boxHeight / scale,
        centerX: (centerX + 0.5) / scale,
        centerY: (centerY + 0.5) / scale,
        length: (length * 1.04 + 1) / scale,
        thickness: (thickness * 1.08 + 1) / scale,
        angle,
        score: pixelCount * Math.min(darkRatio, 0.15)
      });
    }
  });

  // Bỏ vùng trùng nhau (cùng 1 nhãn bắt được ở cả 2 ngưỡng sáng)
  const overlapRatio = (first, second) => {
    const overlapWidth = Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
    const overlapHeight = Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
    if (overlapWidth <= 0 || overlapHeight <= 0) return 0;
    return (overlapWidth * overlapHeight) / Math.min(first.width * first.height, second.width * second.height);
  };
  const regions = [];
  candidates
    .sort((first, second) => second.score - first.score)
    .forEach((candidate) => {
      if (regions.length < MAX_LABEL_REGIONS && regions.every((region) => overlapRatio(region, candidate) < 0.6)) regions.push(candidate);
    });

  return regions;
}

// ----- Bộ đọc chữ (Tesseract) -----
let workerPromise = null;
let progressListener = null;

const WORKER_LOAD_TIMEOUT = 60000; // lần đầu phải tải bộ nhận dạng (~vài MB) từ mạng

async function getWorker() {
  if (!workerPromise) {
    // Tesseract không báo lỗi khi tải dữ liệu thất bại (mạng chập chờn) mà treo luôn,
    // nên tự đặt giới hạn thời gian và bắt lỗi qua errorHandler.
    const pending = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Không tải được bộ đọc chữ. Kiểm tra mạng rồi bấm Thử lại.')),
        WORKER_LOAD_TIMEOUT
      );
      import('tesseract.js')
        .then(({ createWorker }) =>
          createWorker('eng', undefined, {
            logger: (message) => progressListener?.(message),
            errorHandler: (error) => {
              console.error('Tesseract', error);
              reject(new Error('Không tải được bộ đọc chữ. Kiểm tra mạng rồi bấm Thử lại.'));
            }
          })
        )
        .then(resolve, () => reject(new Error('Không tải được bộ đọc chữ. Kiểm tra mạng rồi bấm Thử lại.')))
        .finally(() => clearTimeout(timer));
    });
    workerPromise = pending;
    pending.catch(() => {
      if (workerPromise === pending) workerPromise = null; // lần sau tải lại từ đầu
    });
  }
  return workerPromise;
}

export async function releaseLabelReader() {
  const pending = workerPromise;
  workerPromise = null;
  if (pending) (await pending.catch(() => null))?.terminate();
}

// Đọc chữ trên 1 canvas. Bộ đọc lỗi giữa chừng (bị đóng, hết bộ nhớ…) thì tạo bộ đọc mới và thử lại 1 lần.
async function recognizeText(canvas, pageSegmentationMode) {
  for (let attempt = 1; ; attempt++) {
    try {
      const worker = await getWorker();
      await worker.setParameters({ tessedit_char_whitelist: CHARACTER_WHITELIST, tessedit_pageseg_mode: pageSegmentationMode });
      // Đưa ảnh dạng JPEG: canvas lớn chuyển sang PNG nặng vài MB, Tesseract thỉnh thoảng không mở được
      // ("Error attempting to read image"). JPEG nhẹ hơn nhiều và đọc nhanh hơn.
      const image = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!image) throw new Error('Không tạo được ảnh để đọc');
      const { data } = await worker.recognize(image);
      return data.text || '';
    } catch (error) {
      if (attempt >= 2) throw error;
      await releaseLabelReader();
    }
  }
}

// 7 = 1 dòng chữ (vùng nhãn đã cắt), 6 = 1 khối chữ (nhãn 2 dòng),
// 11 / 12 = chữ rải rác khắp ảnh, 3 = tự động theo bố cục.
const WHOLE_IMAGE_PASSES = ['11', '12', '3'];

function mergeMatches(target, matches) {
  matches.forEach((match) => {
    const existing = target.get(match.entry.itemId);
    if (!existing || (match.certain && !existing.certain)) target.set(match.entry.itemId, match);
  });
}

// Đọc 1 ảnh, onProgress(0..1). Trả về { matches, text, labelRegionCount }.
// 1. Tìm các vùng nhãn, cắt và phóng to từng vùng rồi đọc.
// 2. Đọc thêm cả ảnh (bắt nhãn nằm trên nền trắng mà bước 1 không tách được).
// 3. Vẫn chưa thấy mã nào thì thử thêm cả ảnh xoay 90° hai chiều (ảnh chụp dọc / nhãn dán dọc).
export async function readLabelsFromImage(file, labelIndex, onProgress) {
  const bitmap = await loadBitmap(file);
  const found = new Map();
  const textLines = new Set();
  let completedSteps = 0;
  let totalSteps = 1;

  const read = async (canvas, pageSegmentationMode) => {
    progressListener = (message) => {
      if (message.status === 'recognizing text') onProgress?.(Math.min(0.99, (completedSteps + message.progress) / totalSteps));
    };
    const text = await recognizeText(canvas, pageSegmentationMode);
    completedSteps++;
    onProgress?.(Math.min(0.99, completedSteps / totalSteps));
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => textLines.add(line));
    const matches = findLabelCodes(text, labelIndex);
    mergeMatches(found, matches);
    return matches;
  };

  try {
    const regions = findLabelRegions(bitmap);
    totalSteps = regions.length * 5 + WHOLE_IMAGE_PASSES.length + 2;

    for (const region of regions) {
      // Nhãn đã được nắn thẳng. Đọc 1 dòng, không ra thì đọc kiểu khối chữ (nhãn 2 dòng),
      // rồi bản đã làm sạch mép tối (nhãn trên mặt cong), cuối cùng thử lật ngược (ảnh chụp lộn đầu).
      const attempts = [
        () => read(drawLabelForReading(bitmap, region), '7'),
        () => read(drawLabelForReading(bitmap, region), '6'),
        () => read(drawLabelForReading(bitmap, region, 0, true), '7'),
        () => read(drawLabelForReading(bitmap, region, 0, true), '6'),
        () => read(drawLabelForReading(bitmap, region, 180), '7')
      ];
      for (let attemptIndex = 0; attemptIndex < attempts.length; attemptIndex++) {
        const matches = await attempts[attemptIndex]();
        // Dừng khi đã chắc chắn; khớp gần đúng thì đọc thêm cách khác, may ra ra mã chính xác
        if (matches.some((match) => match.certain)) {
          completedSteps += attempts.length - attemptIndex - 1;
          break;
        }
      }
    }

    const wholeScale = wholeImageScale(bitmap);
    const wholeRegion = { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    const wholeImage = drawForReading(bitmap, wholeRegion, wholeScale);
    const passes = found.size ? WHOLE_IMAGE_PASSES.slice(0, 1) : WHOLE_IMAGE_PASSES;
    for (const pass of passes) await read(wholeImage, pass);

    if (!found.size && !regions.length) {
      await read(drawForReading(bitmap, wholeRegion, wholeScale, 90), '11');
      await read(drawForReading(bitmap, wholeRegion, wholeScale, 270), '11');
    }
    onProgress?.(1);
    return { matches: [...found.values()], text: [...textLines].join('\n'), labelRegionCount: regions.length };
  } finally {
    progressListener = null;
    bitmap.close?.();
  }
}

// ----- Đọc bằng AI (Gemini qua Supabase Edge Function "read-labels") -----
// Chính xác hơn nhiều so với đọc chữ trên máy với nhãn cong, mờ, bị che. Key Gemini nằm trên Supabase.
const AI_IMAGE_SIDE = 1600; // đủ nét cho AI đọc nhãn nhỏ, ảnh gửi đi chỉ vài trăm KB

async function imageToBase64Jpeg(file) {
  const bitmap = await loadBitmap(file);
  try {
    const scale = Math.min(1, AI_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
  } finally {
    bitmap.close?.();
  }
}

export const AI_BATCH_SIZE = 5; // số ảnh tối đa mỗi lần gọi AI (khớp MAX_IMAGES trong function)

// Lỗi khi gọi AI. rateLimited: vượt hạn mức (chờ retryAfterSeconds rồi thử lại); perDay: hết lượt trong ngày.
export class AiReadError extends Error {
  constructor(message, { rateLimited = false, perDay = false, retryAfterSeconds = 0 } = {}) {
    super(message);
    this.rateLimited = rateLimited;
    this.perDay = perDay;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Gửi 1 nhóm ảnh (tối đa AI_BATCH_SIZE) trong 1 lần gọi AI.
// Trả về mảng cùng thứ tự với files: [{ matches, text }]. Lỗi thì ném AiReadError.
export async function readLabelsWithAi(files, labelIndex) {
  const { supabase } = await import('../lib/supabaseClient');
  const images = await Promise.all(files.map(async (file) => ({ image: await imageToBase64Jpeg(file), mimeType: 'image/jpeg' })));
  const knownCodes = [...new Set(labelIndex.map((entry) => entry.code))];
  const { data, error } = await supabase.functions.invoke('read-labels', { body: { images, knownCodes } });
  if (error) {
    let details = null;
    try {
      details = await error.context?.json();
    } catch {
      /* không đọc được nội dung lỗi */
    }
    let message = details?.error || error.message;
    if (/Failed to send|NOT_FOUND|404/i.test(message)) message = 'chưa triển khai function read-labels trên Supabase';
    throw new AiReadError(message, details || {});
  }
  if (data?.error) throw new AiReadError(data.error, data);

  const perPhoto = files.map(() => ({ found: new Map(), textLines: [] }));
  (data?.labels || []).forEach((label) => {
    const photoIndex = Number(label.photo) - 1;
    // AI ghi sai số ảnh -> vẫn giữ món đó, gắn vào ảnh đầu nhóm
    const target = perPhoto[photoIndex] || perPhoto[0];
    const readText = String(label.text || '').trim();
    const suggestedCode = String(label.code || '').trim();
    if (readText) target.textLines.push(suggestedCode && suggestedCode !== readText ? `${readText} → ${suggestedCode}` : readText);

    // AI đọc rõ và mã AI chọn trùng khít với chữ đọc được -> chắc chắn
    const fromText = findLabelCodes(readText, labelIndex);
    let matches = fromText;
    if (!fromText.some((match) => match.certain) && suggestedCode) {
      // Nhãn bị che / mờ: dùng mã AI chọn trong danh sách, nhưng vẫn để người kiểm tra
      const fromSuggestion = findLabelCodes(suggestedCode, labelIndex).filter((match) => match.certain);
      if (fromSuggestion.length) {
        matches = fromSuggestion.map((match) => ({
          ...match,
          certain: label.confidence === 'high' && toComparableCode(readText) === toComparableCode(suggestedCode),
          readText
        }));
      }
    }
    if (label.confidence === 'low') matches = matches.map((match) => ({ ...match, certain: false }));
    mergeMatches(target.found, matches);
  });
  return perPhoto.map(({ found, textLines }) => ({ matches: [...found.values()], text: textLines.join('\n'), model: data?.model }));
}
