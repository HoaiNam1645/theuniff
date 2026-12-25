export const NHAN_VI_TRI = {
  front: 'Front',
  back: 'Back',
  sleeve_left: 'Sleeve Left',
  sleeve_right: 'Sleeve Right',
  neck: 'Neck',
  special_design: 'Special Design',
};

const thanhChu = (message) => (
  typeof message === 'string' ? message : message?.message || message?.reason || JSON.stringify(message)
);

export function docLoiApi(error) {
  const data = error?.response?.data || {};
  const raw = data.errors;
  const fieldErrors = {};
  const listErrors = [];

  if (Array.isArray(raw)) {
    raw.forEach((message) => listErrors.push(thanhChu(message)));
  } else if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([path, messages]) => {
      fieldErrors[path] = (Array.isArray(messages) ? messages : [messages]).map(thanhChu);
    });
  }

  return { message: data.message || error?.message || '', fieldErrors, listErrors };
}

export function tachDuongLoi(path) {
  const match = /^line_items\.(\d+)(?:\.print_files\.(\d+))?(?:\.(.+))?$/.exec(path);
  if (!match) return null;
  return {
    itemIndex: Number(match[1]),
    fileIndex: match[2] !== undefined ? Number(match[2]) : null,
    field: match[3] || null,
  };
}

export function loiCuaFile(fieldErrors, itemIndex, fileIndex) {
  const prefix = `line_items.${itemIndex}.print_files.${fileIndex}.`;
  return Object.entries(fieldErrors || {})
    .filter(([path]) => path.startsWith(prefix))
    .flatMap(([, messages]) => messages);
}

export function boLoiCuaFile(fieldErrors, itemIndex, fileIndex) {
  const prefix = `line_items.${itemIndex}.print_files.${fileIndex}.`;
  return Object.fromEntries(
    Object.entries(fieldErrors || {}).filter(([path]) => !path.startsWith(prefix))
  );
}

export function tomTatLoi({ message, fieldErrors, listErrors }, getLabel) {
  const lines = [];
  Object.entries(fieldErrors || {}).forEach(([path, messages]) => {
    const parsed = tachDuongLoi(path);
    let prefix = '';
    if (parsed) {
      const label = getLabel?.(parsed.itemIndex, parsed.fileIndex);
      const item = label?.item || `Item ${parsed.itemIndex + 1}`;
      prefix = parsed.fileIndex !== null ? `${item} · ${label?.viTri || `#${parsed.fileIndex + 1}`}: ` : `${item}: `;
    }
    messages.forEach((entry) => lines.push(`${prefix}${entry}`));
  });
  (listErrors || []).forEach((entry) => lines.push(entry));
  return lines.length ? lines.join('\n') : message;
}

export function cuonToiLoiDau() {
  setTimeout(() => {
    document.querySelector('.field-loi')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 60);
}
