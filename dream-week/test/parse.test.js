import assert from 'node:assert/strict';
import test from 'node:test';
import { classNo, findDate, parseTsv, periodNo, readTable } from '../public/parse.js';

const days = ['2026-12-28', '2026-12-30', '2027-01-04'];
const opt = { days, classes: Array.from({ length: 12 }, (_, i) => i + 1), periods: [1, 2, 3, 4, 5, 6, 7], date: '2026-12-30' };
const pick = (r, cls, period) => r.cells.find((c) => c.cls === cls && c.period === period);

test('컴시간 모양: 칸 안 두 줄, 1(08:50) 교시, 위쪽 제목 줄', () => {
  const r = readTable(parseTsv('제 2 학년 시간표\n교시\t1반\t2반\t12반\n1(08:50)\t"일본\n현정"\t"국어A\n고혜"\t"음악\n이*"\n6(14:20)\t\t\t'), opt);
  assert.equal(r.cells.length, 6);
  assert.deepEqual(pick(r, 1, 1), { date: '2026-12-30', cls: 1, period: 1, name: '일본', who: '현정', place: '' });
  assert.equal(pick(r, 12, 1).who, '이*');
  assert.equal(pick(r, 2, 6).name, '');
  assert.deepEqual(r.problems, []);
});
test('띄어쓰기·빗금 구분과 장소', () => {
  const r = readTable(parseTsv('교시\t2-1\t2-2\n3교시\t과학 최은 과학실\t기술 가정 / 김엘 / 본관 2층'), opt);
  assert.equal(pick(r, 1, 3).place, '과학실');
  assert.deepEqual([pick(r, 2, 3).name, pick(r, 2, 3).who, pick(r, 2, 3).place], ['기술 가정', '김엘', '본관 2층']);
});
test('학급이 왼쪽인 표는 돌려서 읽음', () => {
  const r = readTable(parseTsv('\t1교시\t2교시\n1반\t국어 가\t수학 나\n2반\t영어 다\t과학 라'), opt);
  assert.equal(pick(r, 2, 1).name, '영어');
  assert.equal(pick(r, 1, 2).name, '수학');
});
test('숫자만 있는 제목 줄', () => {
  const r = readTable(parseTsv('\t1\t2\t3\n1\t국어 가\t수학 나\t영어 다'), opt);
  assert.equal(pick(r, 3, 1).name, '영어');
});
test('목록형과 날짜, 잘못된 줄 안내', () => {
  const r = readTable(parseTsv('날짜\t학급\t교시\t과목\t교사\t장소\n12/28\t2-3\t1\t국어\t가\t\n2027-01-04\t3반\t2교시\t수학\t나\t교실\n12/29\t1\t1\t영어\t다\t'), opt);
  assert.equal(r.cells.length, 2);
  assert.equal(r.cells[1].date, '2027-01-04');
  assert.equal(r.problems.length, 1);
});
test('제목 줄이 없으면 등록하지 않고 안내', () => {
  const r = readTable(parseTsv('국어 가\t수학 나\n영어 다\t과학 라'), opt);
  assert.equal(r.cells.length, 0);
  assert.equal(r.problems.length, 1);
});
test('낱개 규칙', () => {
  assert.equal(classNo('02월 03일'), 3);
  assert.equal(classNo('2학년 7반'), 7);
  assert.equal(classNo('2-12'), 12);
  assert.equal(periodNo('7(15:15)'), 7);
  assert.equal(periodNo('점심'), 0);
  assert.equal(findDate('12.30(수)', days), '2026-12-30');
  assert.equal(findDate('1월 4일', days), '2027-01-04');
});
