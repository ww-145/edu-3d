// 学科与审核状态的展示映射
export const SUBJECTS = [
  { value: 'math', label: '数学' },
  { value: 'physics', label: '物理' },
  { value: 'biology', label: '生物' },
  { value: 'chemistry', label: '化学' },
  { value: 'geography', label: '地理' },
];

export function subjectLabel(value) {
  return SUBJECTS.find((s) => s.value === value)?.label || value;
}

export function modelColorClass(modelId) {
  // 模型 ID 在创建时生成，最后一位随机十六进制字符决定固定配色。
  const digit = Number.parseInt(modelId.slice(-1), 16);
  return digit % 2 === 1 ? 'model-color-green' : 'model-color-blue';
}

export const AUDIT_STATUS = {
  pending: { label: '待审核', type: 'warning' },
  approved: { label: '已批准', type: 'success' },
  rejected: { label: '已拒绝', type: 'danger' },
};

export function auditInfo(value) {
  return AUDIT_STATUS[value] || { label: value, type: 'info' };
}
