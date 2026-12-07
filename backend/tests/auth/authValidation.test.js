import { validatePassword } from '../../src/services/authValidation.js';
describe('Validação de senha', () => {
    it('aceita senha com exatamente seis caracteres', () => {
        expect(() => validatePassword('123456')).not.toThrow();
    });
    it('recusa senha com menos de seis caracteres', () => {
        expect(() => validatePassword('12345')).toThrow('pelo menos 6 caracteres');
    });
    it('mantém o limite máximo de 72 bytes do bcrypt', () => {
        expect(() => validatePassword('a'.repeat(72))).not.toThrow();
        expect(() => validatePassword('a'.repeat(73))).toThrow();
        expect(() => validatePassword('á'.repeat(37))).toThrow();
    });
});
