// Defaults sintéticos: os testes unitários usam mocks e não acessam esse banco.
process.env.DATABASE_URL ||= 'mysql://unit:unit@127.0.0.1:3306/deckit_unit';
process.env.JWT_SECRET ||= 'unit-test-secret-never-use-in-production';
export {};
