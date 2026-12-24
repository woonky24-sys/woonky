import test from 'node:test';
import assert from 'node:assert/strict';
import { dayFromTitle, knownSubjects, matchWord, periodFromLabel } from '../public/words.js';

test('아는 낱말에 맞추기', () => {
  const s = knownSubjects(['국어A', '국어B']);
  assert.deepEqual(matchWord('수학', s), { text: '수학', sure: true });
  assert.deepEqual(matchWord('어 &'.replace('어', '국어'), s), { text: '국어A', sure: false });
  assert.equal(matchWord('56', s).text, 'SC');
  assert.deepEqual(matchWord('국어', s, ['국어A', '국어B']), { text: '국어', sure: false });
  assert.deepEqual(matchWord('롱길', ['홍길', '나래']), { text: '홍길', sure: false });
  assert.deepEqual(matchWord('박새별', ['홍길', '나래']), { text: '박새별', sure: false });
  assert.deepEqual(matchWord('나라', ['나래', '나랴']), { text: '나라', sure: false }, '비슷한 이름이 둘이면 고치지 않음');
});
test('제목의 날짜와 왼쪽 교시', () => {
  const days = ['2026-12-28', '2026-12-30', '2027-01-04'];
  assert.equal(dayFromTitle('제 2 학년 시간표 수(30일)', days), '2026-12-30');
  assert.equal(dayFromTitle('시간표 월(4일)', days), '2027-01-04');
  assert.equal(dayFromTitle('시간표', days), null);
  const ps = [{ no: 1, start: '08:50' }, { no: 5, start: '13:25' }];
  assert.equal(periodFromLabel('1(08:50)', ps), 1);
  assert.equal(periodFromLabel('S(13:25)', ps), 5);
  assert.equal(periodFromLabel('교시', ps), 0);
});
