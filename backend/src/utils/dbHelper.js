//Oracle의 DATE, TIMESTAMP, LOB 객체를
//안전한 JSON 직렬화 형태로 정규화하는 toJson 유틸리티입니다.

/**
 * 단일 행 또는 행 배열을 JSON 응답에 안전한 형태로 정규화
 */
export function toJson(rows) {
  if (!rows) return null;
  if (Array.isArray(rows)) {
    return rows.map((row) => normalizeRow(row));
  }
  return normalizeRow(rows);
}

function normalizeRow(row) {
  if (!row || typeof row !== 'object') return row;

  const normalized = {};
  for (const [key, value] of Object.entries(row)) {
    if (value instanceof Date) {
      normalized[key] = value.toISOString();
    } else {
      normalized[key] = value;
    }
  }
  return normalized;
}
