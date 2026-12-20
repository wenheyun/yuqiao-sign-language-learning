// 用于在导入前模拟 utf8mb4_0900_ai_ci 的大小写及重音不敏感查重。
// 数据库唯一索引仍是最终约束，此处用于提前报错并保证统计一致。
export function toCollationKey(value) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US');
}
