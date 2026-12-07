import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail, isValidPassword, getPasswordError, isValidCode } from '../utils/auth.js';

test('distingue senha curta de senha longa para orientar o usuário sem termos técnicos', () => {
  assert.equal(getPasswordError('curta'), 'passwordTooShort');
  assert.equal(getPasswordError('á'.repeat(37)), 'passwordTooLong');
  assert.equal(getPasswordError('UmaSenhaLonga123!'), '');
  assert.equal(getPasswordError('123456'), '');
  assert.equal(isValidPassword('12345'), false);
  assert.equal(isValidPassword('123456'), true);
});

test('valida email e senha de acordo com o backend, inclusive limite UTF-8 do bcrypt', () => {
  assert.equal(isValidEmail('pessoa@example.com'), true);
  assert.equal(isValidEmail('email-invalido'), false);
  assert.equal(isValidPassword('UmaSenhaLonga123!'), true);
  assert.equal(isValidPassword('curta'), false);
  assert.equal(isValidPassword('a'.repeat(72)), true);
  assert.equal(isValidPassword('a'.repeat(73)), false);
  assert.equal(isValidPassword('á'.repeat(37)), false);
  assert.equal(isValidPassword('😀'.repeat(18)), true);
  assert.equal(isValidPassword('😀'.repeat(19)), false);
});

test('valida código de seis dígitos preservando zeros à esquerda', () => {
  assert.equal(isValidCode('012345'), true);
  assert.equal(isValidCode('12345'), false);
  assert.equal(isValidCode('1234567'), false);
  assert.equal(isValidCode('abcdef'), false);
  assert.equal(isValidCode(123456), false);
});
