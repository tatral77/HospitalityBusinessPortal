// Every e2e test process talks to the isolated test schema, never dennys_ops.
process.env.DB_SCHEMA = process.env.TEST_DB_SCHEMA || 'dennys_ops_test';
delete process.env.DATABASE_URL;
process.env.STORAGE_DIR = require('path').join(__dirname, '..', 'storage-test');
process.env.SMTP_HOST = '';
