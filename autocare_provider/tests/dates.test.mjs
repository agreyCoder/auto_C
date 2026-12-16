import {test} from 'node:test';import assert from 'node:assert/strict';import {dateInput,toTanzaniaInput} from '../src/lib/dates.ts';
test('local Tanzania time maps to UTC consistently',()=>{assert.equal(dateInput('2026-10-10 10:30'),'2026-10-10T07:30:00.000Z');assert.equal(toTanzaniaInput(new Date('2026-10-10T07:30:00Z')),'2026-10-10 10:30');});
test('explicit timezone is retained and malformed input rejected',()=>{assert.equal(dateInput('2026-10-10T10:30:00+03:00'),'2026-10-10T07:30:00.000Z');assert.throws(()=>dateInput('tomorrow'),/valid date/);});
