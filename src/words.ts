/** The plugin's words, in its five languages. */
import { L } from './i18n.ts';

export const W = {
  ofGoal: L('of {goal}', 'de {goal}', 'von {goal}', '目标 {goal}', '目標 {goal}'),
  toGo: L('{n} to go', 'faltan {n}', 'noch {n}', '还差 {n}', '還差 {n}'),
  reached: L('Goal reached', 'Objetivo cumplido', 'Ziel erreicht', '已达成目标', '已達成目標'),
  left: L('{n} left', 'quedan {n}', 'noch {n} übrig', '剩余 {n}', '剩餘 {n}'),
  over: L('{n} over', '{n} de más', '{n} darüber', '超出 {n}', '超出 {n}'),
  limit: L('limit {goal}', 'límite {goal}', 'Limit {goal}', '上限 {goal}', '上限 {goal}'),
  noNumber: L('No number in {where}', 'Sin número en {where}', 'Keine Zahl in {where}', '{where} 中没有数字', '{where} 中沒有數字'),
  outside: L('{where}: only cells A1 to {last} are read', '{where}: solo se leen las celdas de A1 a {last}', '{where}: Gelesen werden nur die Zellen A1 bis {last}', '{where}：只读取 A1 到 {last} 的单元格', '{where}：只讀取 A1 到 {last} 的儲存格'),
  noRows: L('The sheet has no rows', 'La hoja no tiene filas', 'Die Tabelle hat keine Zeilen', '表格没有数据行', '試算表沒有資料列'),
  noColumn: L('No column “{name}”', 'No hay columna «{name}»', 'Keine Spalte „{name}“', '没有“{name}”列', '沒有「{name}」欄'),
};

export const PICKS = {
  last: L('The last one', 'El último', 'Den letzten', '最后一个', '最後一個'),
  first: L('The first one', 'El primero', 'Den ersten', '第一个', '第一個'),
  sum: L('The sum', 'La suma', 'Die Summe', '总和', '總和'),
  average: L('The average', 'La media', 'Den Durchschnitt', '平均值', '平均值'),
  max: L('The largest', 'El mayor', 'Den größten', '最大值', '最大值'),
  min: L('The smallest', 'El menor', 'Den kleinsten', '最小值', '最小值'),
  count: L('How many rows have one', 'Cuántas filas tienen', 'Wie viele Zeilen einen haben', '有数值的行数', '有數值的列數'),
};
export type Pick = keyof typeof PICKS;
