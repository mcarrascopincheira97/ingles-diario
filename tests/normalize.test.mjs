import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, isAcceptable } from '../js/core/normalize.js';

test('mayúsculas, puntuación y espacios', () => {
  assert.equal(normalize('  The   Truck is BROKEN!  '), 'the truck is broken');
  assert.equal(normalize('Yes, sir.'), 'yes sir');
});

test('contracciones', () => {
  assert.equal(normalize("I'm late"), normalize('I am late'));
  assert.equal(normalize("We don't know"), normalize('We do not know'));
  assert.equal(normalize("It won't start"), normalize('It will not start'));
  assert.equal(normalize("I can't"), normalize('I cannot'));
  assert.equal(normalize('I can not'), normalize('I cannot'));
  assert.equal(normalize("They've finished"), normalize('They have finished'));
  assert.equal(normalize("It's ready"), normalize('It is ready'));
  assert.equal(normalize("Let's go"), normalize('Let us go'));
});

test('apóstrofo curvo del teclado del iPhone', () => {
  assert.equal(normalize('I’m here'), 'i am here');
  assert.equal(normalize('don’t'), 'do not');
});

test("el 's posesivo no se convierte en 'is'", () => {
  assert.equal(normalize("the manager's report"), 'the managers report');
});

test('guiones se tratan como espacios', () => {
  assert.equal(normalize('follow-up'), normalize('follow up'));
});

test('variantes aceptadas', () => {
  const accepted = ['We are behind schedule', "We're behind schedule"];
  assert.equal(isAcceptable("we’re behind schedule.", accepted), true);
  assert.equal(isAcceptable('We are behind the schedule', accepted), false);
  assert.equal(isAcceptable('   ', accepted), false);
});
